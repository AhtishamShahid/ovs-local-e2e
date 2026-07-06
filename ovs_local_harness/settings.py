from odl_video.settings import *  # noqa: F401,F403

INSTALLED_APPS = list(INSTALLED_APPS) + ["ovs_local_harness.apps.HarnessConfig"]  # noqa: F405
