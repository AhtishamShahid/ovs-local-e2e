import os

from django.apps import AppConfig


class HarnessConfig(AppConfig):
    name = "ovs_local_harness"
    verbose_name = "OVS local e2e harness"

    def ready(self):
        # 1) Redirect Dropbox endpoints to the mock (module globals; read at call time).
        from cloudsync import dropbox_api

        tok = os.environ.get("DROPBOX_OAUTH_TOKEN_URL")
        dl = os.environ.get("DROPBOX_SHARED_LINK_FILE_URL")
        if tok:
            dropbox_api.OAUTH_TOKEN_URL = tok
        if dl:
            dropbox_api.SHARED_LINK_FILE_URL = dl

        # 2) Serve playback from MinIO instead of CloudFront.
        endpoint = os.environ.get("VIDEO_LOCAL_PLAYBACK_ENDPOINT")
        if endpoint:
            from ui import models as ui_models

            def _minio_url(self):
                return "{e}/{b}/{k}".format(
                    e=endpoint.rstrip("/"), b=self.bucket_name, k=self.s3_object_key
                )

            ui_models.VideoS3.cloudfront_url = property(_minio_url)
