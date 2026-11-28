"""
oracle-usage -- check the whole Oracle tenancy against the Always Free allowance, from the PC.

WHY. The account is pay-as-you-go since 2026-11-27, so anything above the free allowance is billed. The server can
watch its own traffic and disk (linux/usage-check.mjs) but not what else exists in the account: a second server, a
resize, a spare volume or a forgotten backup would each start a bill. Jamin, 2026-11-27: "We should also be
constantly compressing and making efficiency gains so we don't surpass the limit."

LIMITS (Oracle "Always Free Resources", docs.oracle.com, read 2026-11-27):
  A1 Flex: "the first 1,500 OCPU hours and 9,000 GB hours per month for free". A 31-day month is 744 hours, so
           2 OCPU / 12 GB running all month (1,488 / 8,928) is the whole allowance: any more A1 capacity bills.
  Block:   "200 GB total of combined boot volume and block volume" and "Five total volume backups".
  Any other compute shape is checked too: only VM.Standard.A1.Flex and VM.Standard.E2.1.Micro are free.

LOUD. Exit 1 and a Windows notification naming each line crossed; the result is in ~/.oci/usage-status.json.
Runs from the scheduled task PexiOracleUsage (daily). Read-only: it lists, never changes.

    py oracle-usage.py
"""
import datetime
import json
import os
import subprocess
import sys

import oci

HOME = os.path.join(os.environ.get("USERPROFILE", os.path.expanduser("~")), ".oci")
CONFIG = os.path.join(HOME, "config")
STATUS = os.path.join(HOME, "usage-status.json")
FREE_SHAPES = {"VM.Standard.A1.Flex", "VM.Standard.E2.1.Micro"}
A1_OCPU, A1_GB = 2, 12          # the monthly hours, spread over a 31-day month
BLOCK_GB, BACKUPS = 200, 5


def judge(instances, boot_gb, block_gb, backups):
    """instances: [(name, shape, ocpus, memory_gb)] that are not terminated. Returns the crossed lines."""
    problems = []
    a1 = [i for i in instances if i[1] == "VM.Standard.A1.Flex"]
    ocpu = sum(i[2] for i in a1)
    mem = sum(i[3] for i in a1)
    if ocpu > A1_OCPU or mem > A1_GB:
        problems.append(f"A1 servers total {ocpu:g} OCPU / {mem:g} GB; free is {A1_OCPU} / {A1_GB} for a full month")
    for name, shape, _, _ in instances:
        if shape not in FREE_SHAPES:
            problems.append(f"server {name} uses {shape}, which is not an Always Free shape")
    if boot_gb + block_gb > BLOCK_GB:
        problems.append(f"boot + block volumes total {boot_gb + block_gb:g} GB; free is {BLOCK_GB} GB")
    if backups > BACKUPS:
        problems.append(f"{backups} volume backups; free is {BACKUPS}")
    return problems


def notify(text):
    ps = ("[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType=WindowsRuntime] > $null;"
          "$x = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent(1);"
          f"$x.GetElementsByTagName('text')[0].AppendChild($x.CreateTextNode('Pexi Oracle: {text[:200]}'.Replace(\"'\", ''))) > $null;"
          "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Pexi').Show([Windows.UI.Notifications.ToastNotification]::new($x))")
    subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, timeout=60)


def main():
    cfg = oci.config.from_file(CONFIG)
    comp = cfg["tenancy"]
    compute = oci.core.ComputeClient(cfg, timeout=(10, 60))
    block = oci.core.BlockstorageClient(cfg, timeout=(10, 60))
    ident = oci.identity.IdentityClient(cfg, timeout=(10, 60))
    live = lambda xs: [x for x in xs if x.lifecycle_state not in ("TERMINATED", "TERMINATING")]
    instances = [(i.display_name, i.shape, i.shape_config.ocpus, i.shape_config.memory_in_gbs)
                 for i in live(oci.pagination.list_call_get_all_results(compute.list_instances, comp).data)]
    boot_gb = 0
    for ad in ident.list_availability_domains(comp).data:
        boot_gb += sum(v.size_in_gbs for v in live(oci.pagination.list_call_get_all_results(
            block.list_boot_volumes, availability_domain=ad.name, compartment_id=comp).data))
    block_gb = sum(v.size_in_gbs for v in live(oci.pagination.list_call_get_all_results(block.list_volumes, compartment_id=comp).data))
    backups = len(live(oci.pagination.list_call_get_all_results(block.list_volume_backups, compartment_id=comp).data)) + \
        len(live(oci.pagination.list_call_get_all_results(block.list_boot_volume_backups, compartment_id=comp).data))
    problems = judge(instances, boot_gb, block_gb, backups)
    status = {"checked": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
              "instances": instances, "boot_gb": boot_gb, "block_gb": block_gb, "backups": backups, "problems": problems}
    with open(STATUS, "w", encoding="utf-8") as f:
        json.dump(status, f, indent=2)
    print(json.dumps(status, indent=2))
    if problems:
        notify("; ".join(problems))
        sys.exit(1)


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        ok = [("pexi-server", "VM.Standard.A1.Flex", 2, 12)]
        assert judge(ok, 100, 0, 0) == []
        assert judge(ok + [("x", "VM.Standard.A1.Flex", 1, 6)], 150, 0, 0)          # a second A1 server bills
        assert judge([("y", "VM.Standard.E4.Flex", 1, 8)], 50, 0, 0)               # a paid shape
        assert judge(ok, 100, 120, 0)                                              # 220 GB of volumes
        assert judge(ok, 100, 0, 6)                                                # 6 backups
        print("self-test passed")
        sys.exit(0)
    try:
        main()
    except Exception as e:  # loud: a check that cannot run is a failure, not a pass
        with open(STATUS, "w", encoding="utf-8") as f:
            json.dump({"error": repr(e)[:500]}, f)
        notify(f"usage check could not run: {e!r}"[:200])
        raise
