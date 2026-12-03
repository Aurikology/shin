# Writes a throwaway Xcode project: an empty host app plus a UI test bundle that drives the installed Pexi.
# Usage: ruby make-project.rb <out-dir> <folder holding GateTests.swift>   (needs the xcodeproj gem CocoaPods ships)
require 'xcodeproj'
require 'fileutils'

out, src = ARGV
FileUtils.mkdir_p(out)
FileUtils.cp(File.join(src, 'GateTests.swift'), out)
File.write(File.join(out, 'Host.swift'),
           "import SwiftUI\n@main struct GateHost: App { var body: some Scene { WindowGroup { Text(\"gate\") } } }\n")

proj = Xcodeproj::Project.new(File.join(out, 'Gate.xcodeproj'))
host = proj.new_target(:application, 'GateHost', :ios, '17.0')
tests = proj.new_target(:ui_test_bundle, 'GateTests', :ios, '17.0')
host.add_file_references([proj.main_group.new_file('Host.swift')])
tests.add_file_references([proj.main_group.new_file('GateTests.swift')])
tests.add_dependency(host)
[host, tests].each do |t|
  t.build_configurations.each do |c|
    c.build_settings['GENERATE_INFOPLIST_FILE'] = 'YES'
    c.build_settings['SWIFT_VERSION'] = '5.0'
    c.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = "com.getpexi.gate.#{t.name.downcase}"
    c.build_settings['CODE_SIGN_IDENTITY'] = '-'
  end
end
tests.build_configurations.each { |c| c.build_settings['TEST_TARGET_NAME'] = 'GateHost' }
proj.save

scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(host)
scheme.add_test_target(tests)
scheme.save_as(proj.path, 'Gate', true)
