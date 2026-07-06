from django.apps import AppConfig


class HarnessConfig(AppConfig):
    name = "ovs_local_harness"
    verbose_name = "OVS local e2e harness"

    def ready(self):
        # monkeypatches added in Task 2
        pass
