import XCTest

/// Drives the installed Pexi and writes down what happened. It does not judge: judge.mjs reads events.jsonl.
/// Settings arrive as TEST_RUNNER_GATE_* on the xcodebuild command (they lose the TEST_RUNNER_ prefix here).
final class GateTests: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "com.getpexi.app")
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    let env = ProcessInfo.processInfo.environment
    var out: String { env["GATE_OUT"] ?? NSTemporaryDirectory() }
    /// allow | deny | once : the answer given to location prompts. Everything else is allowed.
    var answer: String { env["GATE_ANSWER"] ?? "allow" }
    var phase = "first"
    var shots = 0

    override func setUp() { continueAfterFailure = false }

    // MARK: record

    func log(_ fields: [String: Any]) {
        var f = fields
        f["phase"] = phase
        // Set while the version shoppers have now is being driven (extras): its prompts are recorded, not judged.
        if env["GATE_PREV"] == "1" { f["prev"] = true }
        guard let data = try? JSONSerialization.data(withJSONObject: f, options: [.sortedKeys]),
              let line = String(data: data, encoding: .utf8) else { return }
        let path = out + "/events.jsonl"
        if !FileManager.default.fileExists(atPath: path) { FileManager.default.createFile(atPath: path, contents: nil) }
        let h = FileHandle(forWritingAtPath: path)!
        h.seekToEndOfFile()
        h.write((line + "\n").data(using: .utf8)!)
        h.closeFile()
    }

    @discardableResult
    func shot(_ name: String) -> String {
        shots += 1
        let file = String(format: "%@-%02d-%@.png", phase, shots, name)
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: out + "/" + file))
        return file
    }

    func texts(_ e: XCUIElement) -> [String] {
        e.staticTexts.allElementsBoundByIndex.map { $0.label }.filter { !$0.isEmpty }
    }

    // MARK: prompts

    /// Reads and answers one prompt if one is up. "system" is iOS itself; "app" is a native dialog inside Pexi
    /// (the web view's own location question is one of those).
    @discardableResult
    func handlePrompt() -> Bool {
        for (source, host) in [("system", springboard), ("app", app)] {
            let alert = host.alerts.firstMatch
            if !alert.exists { continue }
            sleep(1)
            let title = alert.label
            let body = texts(alert)
            let buttons = alert.buttons.allElementsBoundByIndex.map { $0.label }
            let file = shot("prompt-" + source)
            let isLocation = (title + " " + body.joined(separator: " ")).lowercased().contains("location")
            var wanted = ["Allow While Using App", "Allow", "OK", "Continue"]
            if isLocation && answer == "deny" { wanted = ["Don’t Allow", "Don't Allow", "Cancel", "OK"] }
            if isLocation && answer == "once" { wanted = ["Allow Once", "Allow", "OK"] }
            let pick = wanted.first { buttons.contains($0) } ?? buttons.last ?? ""
            log(["type": "prompt", "source": source, "title": title, "texts": body, "buttons": buttons,
                 "tapped": pick, "shot": file])
            if !pick.isEmpty { alert.buttons[pick].firstMatch.tap() }
            sleep(2)
            return true
        }
        return false
    }

    /// Answers prompts for `seconds`, so one that arrives late is still read.
    func watch(_ seconds: TimeInterval) {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end {
            if !handlePrompt() { usleep(500_000) }
        }
    }

    // MARK: screens

    func el(_ label: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    var onCamera: Bool {
        let marker = env["GATE_CAMERA_MARK"] ?? "Settings"
        return app.buttons[marker].exists && !app.buttons["Accept and continue"].exists
            && !app.buttons["Continue"].exists
    }

    /// The camera's scan button, in this checkout's words and the older ones ("Scan the barcode" became "Check price" in
    /// the receipt redesign, 2026-12-21): the extras check runs the version shoppers have and this one in the same pass.
    var scanButton: XCUIElement {
        app.buttons.matching(NSPredicate(format: "label IN %@", ["Check price", "Scan the barcode"])).firstMatch
    }

    func tapIfThere(_ label: String) -> Bool {
        let b = app.buttons[label].firstMatch
        if b.exists && b.isEnabled && b.isHittable { b.tap(); return true }
        return false
    }

    func screenSummary() -> [String: Any] {
        let t = app.staticTexts.allElementsBoundByIndex.prefix(6).map { String($0.label.prefix(90)) }
        let b = app.buttons.allElementsBoundByIndex.prefix(14).map { String($0.label.prefix(60)) }
        return ["texts": Array(t), "buttons": Array(b)]
    }

    /// From wherever the app is, tap through the first-run screens to the camera.
    func walk() -> Bool {
        var tappedPerm = Set<String>()
        var last = ""
        var same = 0
        for step in 0..<60 {
            if handlePrompt() { continue }
            if onCamera { shot("camera"); log(["type": "reached", "screen": "camera", "steps": step]); return true }
            let s = screenSummary()
            let key = "\(s)"
            same = key == last ? same + 1 : 0
            last = key
            if same == 0 { var e = s; e["type"] = "screen"; e["shot"] = shot("screen"); log(e) }
            if same > 6 { break }

            if tapIfThere("Accept and continue") { sleep(3); continue }
            var didPerm = false
            for name in ["Camera access", "Location access"] where !tappedPerm.contains(name) {
                let row = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch
                if row.exists && row.isHittable {
                    tappedPerm.insert(name)
                    log(["type": "tapped", "what": name])
                    row.tap()
                    watch(6)
                    didPerm = true
                    break
                }
            }
            if didPerm { continue }
            if ["Continue", "Get started", "Get Started", "Next", "Done", "Start scanning", "Got it"].contains(where: tapIfThere) {
                sleep(2); continue
            }
            // A choice screen holds Continue back until something is picked.
            let skip = ["Back", "←", "Skip", "Continue", "Not now", "−", "+", ""]
            // The web view reports its option rows as plain elements with value "0" until picked.
            let rows = app.otherElements.matching(NSPredicate(format: "value == %@ AND label != %@", "0", ""))
            let choices = (rows.allElementsBoundByIndex + app.switches.allElementsBoundByIndex
                           + app.radioButtons.allElementsBoundByIndex + app.buttons.allElementsBoundByIndex)
                .filter { !skip.contains($0.label) && !$0.label.lowercased().contains("skip") && $0.isHittable }
            if same % 2 == 0, let c = choices.first { c.tap(); sleep(1); continue }
            if tapIfThere("Not now") { sleep(2); continue }
            sleep(2)
        }
        log(["type": "stuck", "shot": shot("stuck"), "tree": String(app.debugDescription.suffix(6000))])
        return false
    }

    // MARK: runs

    /// Clean install: first run to the camera, then force-quit and open again.
    func testFirstAndSecondLaunch() {
        app.launch()
        watch(6)
        _ = walk()
        watch(12)
        shot("settled")
        app.terminate()
        sleep(3)
        phase = "second"
        let start = Date()
        app.launch()
        let deadline = Date().addingTimeInterval(30)
        var seen: Double? = nil
        while Date() < deadline {
            if handlePrompt() { continue }
            if onCamera { seen = Date().timeIntervalSince(start); break }
            usleep(200_000)
        }
        log(["type": "reopen", "reachedCamera": seen != nil, "seconds": seen ?? -1])
        watch(20)
        shot("settled")
    }

    /// The whole-phone Location Services switch, reached the way a shopper reaches it.
    func setLocationServices(_ on: Bool) {
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        settings.terminate()
        settings.launch()
        func open(_ label: String) {
            let row = settings.staticTexts[label].firstMatch
            for _ in 0..<8 where !(row.exists && row.isHittable) { settings.swipeUp() }
            XCTAssertTrue(row.exists, "no row \(label) in Settings")
            row.tap()
            sleep(2)
        }
        open("Privacy & Security")
        open("Location Services")
        let toggle = settings.switches["Location Services"].firstMatch
        XCTAssertTrue(toggle.waitForExistence(timeout: 10), "no Location Services switch")
        // iOS sometimes drops the tap: it landed on the switch and nothing moved, twice in a row on build 18 (2026-12-25).
        for _ in 0..<3 where (toggle.value as? String == "1") != on {
            toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).press(forDuration: 0.15)
            sleep(2)
            for label in ["Turn Off", "Turn On", "OK"] {
                let b = settings.buttons[label].firstMatch
                if b.exists { b.tap(); break }
            }
            sleep(2)
        }
        phase = "setup"
        shot(on ? "location-services-on" : "location-services-off")
        XCTAssertEqual(toggle.value as? String, on ? "1" : "0", "Location Services did not change")
        settings.terminate()
    }

    func testLocationServicesOff() { setLocationServices(false) }
    func testLocationServicesOn() { setLocationServices(true) }

    // MARK: only the installed app has these

    let item = "kraft dinner original 225g"

    func freshLaunch() {
        app.terminate()
        app.launch()
        watch(8)
    }

    func press(_ label: String, _ wait: UInt32 = 3) {
        let b = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@ AND elementType IN %@", label,
            [XCUIElement.ElementType.button.rawValue, XCUIElement.ElementType.switch.rawValue])).firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 20), "no control \(label)")
        b.tap()
        sleep(wait)
    }

    /// The first of these labels on screen. The extras check saves an item in the version shoppers have, whose words
    /// can be older than this checkout's ("Type name" became "Find a product" in the receipt redesign, 2026-12-21).
    func pressAny(_ labels: [String], _ wait: UInt32 = 3) {
        let b = app.descendants(matching: .any).matching(NSPredicate(format: "label IN %@ AND elementType IN %@", labels,
            [XCUIElement.ElementType.button.rawValue, XCUIElement.ElementType.switch.rawValue])).firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 20), "no control \(labels.joined(separator: " / "))")
        b.tap()
        sleep(wait)
    }

    /// The price pad's own button: "Price it" until the receipt redesign, "Check price" since. The camera behind the pad
    /// has a "Check price" of its own, so this takes the lowest one that can be tapped, and only once a price is typed.
    func pressPadConfirm(_ wait: UInt32) {
        let q = app.buttons.matching(NSPredicate(format: "label IN %@", ["Price it", "Check price"]))
        let end = Date().addingTimeInterval(20)
        while Date() < end {
            let ready = q.allElementsBoundByIndex.filter { $0.isHittable && $0.isEnabled }
            if let b = ready.max(by: { $0.frame.maxY < $1.frame.maxY }) {
                shot("pad")
                b.tap()
                sleep(wait)
                return
            }
            usleep(500_000)
        }
        shot("no-pad-button")
        XCTFail("no price pad button (Price it / Check price)")
    }

    /// From the camera: type a product, give a shelf price, save the answer.
    func testSaveItem() {
        phase = "save"
        freshLaunch()
        pressAny(["Find a product", "Type name"])
        let field = app.webViews.textFields.firstMatch.exists ? app.webViews.textFields.firstMatch
            : app.webViews.searchFields.firstMatch
        field.tap()
        sleep(1)
        field.typeText(item + "\n")
        sleep(8)
        for digit in ["2", "0", "0"] { press(digit, 1) }
        pressPadConfirm(10)
        shot("answer")
        // A range opens half height, with Save it below the fold, where a tap does nothing. A priced answer is a full
        // page with Save it as the bookmark at the top, and has no Show more.
        if app.buttons["Show more"].firstMatch.exists { press("Show more", 2) }
        press("Save it")
        shot("saved")
        log(["type": "item-saved"])
    }

    /// Is the saved item still listed? Looks in Saved items (under Progress), not the recent scans above it.
    func testCheckSaved() {
        phase = env["GATE_PHASE"] ?? "check"
        freshLaunch()
        // A version with a newer agreement asks once more after the update (version 6, build 20). Written down, then accepted.
        let accept = app.buttons["Accept and continue"].firstMatch
        let asked = accept.exists
        log(["type": "agreement", "askedAgain": asked, "shot": asked ? shot("agreement") : ""])
        if asked { accept.tap(); sleep(4) }
        press("Settings")
        press("Progress", 4)
        let row = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Saved items")).firstMatch
        for _ in 0..<6 where !(row.exists && row.isHittable) { app.swipeUp() }
        XCTAssertTrue(row.exists, "no Saved items row on Progress")
        row.tap()
        sleep(4)
        let found = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label CONTAINS[c] %@", "kraft dinner")).firstMatch.exists
        shot("saved-items")
        if !found { log(["type": "tree", "tree": String(app.debugDescription.suffix(8000))]) }
        log(["type": "saved-item", "found": found])
    }

    /// Force-quit, open, time until the camera screen answers. Includes the test driver's own launch overhead.
    func testColdStart() {
        phase = "cold"
        for i in 1...5 {
            app.terminate()
            sleep(3)
            let start = Date()
            app.launch()
            let launched = Date().timeIntervalSince(start)
            var seconds = -1.0
            while Date().timeIntervalSince(start) < 40 {
                if scanButton.exists { seconds = Date().timeIntervalSince(start); break }
                if handlePrompt() { continue }
                usleep(100_000)
            }
            log(["type": "cold-start", "run": i, "seconds": seconds, "launchCall": launched])
        }
        shot("camera")
    }

    /// Opened with no way to reach the server.
    func testNoServer() {
        phase = "noserver"
        freshLaunch()
        sleep(8)
        let words = app.webViews.staticTexts.count
        shot("launch")
        log(["type": "no-server", "texts": words, "camera": scanButton.exists])
    }

    /// Clean install at the current text size: first-run screens, camera, paywall.
    func testScreens() {
        phase = "screens"
        app.launch()
        watch(6)
        let arrived = walk()
        log(["type": "screens-walk", "camera": arrived])
        press("Settings")
        shot("settings")
        // The row reads "Pexi Plus" and then its value ("View plans") as one label since the redesign.
        let plus = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Pexi Plus")).firstMatch
        for _ in 0..<14 where !(plus.exists && plus.isHittable) { app.swipeUp() }
        XCTAssertTrue(plus.isHittable, "cannot reach Pexi Plus in Settings")
        plus.tap()
        sleep(8)
        shot("paywall-top")
        app.swipeUp()
        sleep(1)
        shot("paywall-lower")
    }

    func testExplore() {
        app.activate()
        sleep(5)
        print(app.debugDescription)
    }
}
