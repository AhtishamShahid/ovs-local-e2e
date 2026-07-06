# OVS Local E2E Harness — task runner.
# Run `make` or `make help` to see all targets.

# --- paths (override on the CLI, e.g. `make up OVS_DIR=/path/to/odl-video-service`) ---
HARNESS_DIR := $(patsubst %/,%,$(dir $(abspath $(lastword $(MAKEFILE_LIST)))))
OVS_DIR     ?= $(abspath $(HARNESS_DIR)/../odl-video-service)

# docker compose substitutes ${HARNESS_ROOT} in docker-compose.harness.yml
export HARNESS_ROOT := $(HARNESS_DIR)

# merged docker compose (OVS base + harness overlay)
DC := docker compose \
	-f $(OVS_DIR)/docker-compose.yml \
	-f $(HARNESS_DIR)/docker-compose.harness.yml \
	--project-directory $(OVS_DIR)

KC := $(DC) exec -T keycloak /opt/keycloak/bin/kcadm.sh

.DEFAULT_GOAL := help
.PHONY: help hosts setup up down stop reset ps health logs logs-web logs-celery \
        logs-mc logs-dropbox logs-keycloak build restart nginx keycloak-passwords \
        keycloak-pubkey test test-install ui pipeline status shell minio open

## ----- Help -----
help: ## Show this help
	@echo "OVS Local E2E Harness — targets:"
	@echo ""
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| sort | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'
	@echo ""
	@echo "Paths:  OVS_DIR=$(OVS_DIR)"

## ----- One-time setup -----
hosts: ## Add required /etc/hosts aliases (uses sudo; idempotent)
	@grep -q "ovs-minio.odl.local" /etc/hosts || \
		echo "127.0.0.1 ovs-minio.odl.local kc.odl.local mock-dropbox.odl.local fake-mediaconvert.odl.local" \
		| sudo tee -a /etc/hosts >/dev/null && echo "aliases present."

setup: hosts up keycloak-passwords keycloak-pubkey test-install ## Full first-time setup (hosts, stack, keycloak, playwright)
	@echo "Setup complete. Try: make test"

## ----- Stack lifecycle -----
up: ## Start the whole stack (detached)
	$(DC) up -d
	@echo "App: http://ovs.odl.local:8089  |  MinIO: http://localhost:9001"

down: ## Stop and remove containers (keeps data volumes)
	$(DC) down

stop: ## Stop containers (keeps them)
	$(DC) stop

reset: ## Full reset — remove containers AND volumes (wipes MinIO/mock data)
	$(DC) down -v

ps: ## Show service status
	@$(DC) ps

health: ## Curl-check every service
	@printf "OVS nginx:         "; curl -s -m6 -o /dev/null -w "%{http_code}\n" -H "Host: ovs.odl.local:8089" http://localhost:8089/ || echo down
	@printf "Keycloak realm:    "; curl -s -m6 -o /dev/null -w "%{http_code}\n" http://localhost:7080/realms/ovs-local || echo down
	@printf "mock-dropbox:      "; curl -s -m6 -o /dev/null -w "%{http_code}\n" -X POST http://localhost:8090/oauth2/token || echo down
	@printf "fake-mediaconvert: "; curl -s -m6 -o /dev/null -w "%{http_code}\n" http://localhost:8091/2017-08-29/jobs/health || echo down
	@printf "MinIO:             "; curl -s -m6 -o /dev/null -w "%{http_code}\n" http://localhost:9000/minio/health/live || echo down

build: ## Rebuild the mock service images
	$(DC) up -d --build mock-dropbox fake-mediaconvert

restart: ## Recreate web+celery (after code/.env change) and bounce nginx
	$(DC) up -d --force-recreate web celery
	$(DC) restart nginx
	@echo "recreated web/celery + bounced nginx"

nginx: ## Bounce nginx (fixes a 502 after web was recreated)
	$(DC) restart nginx

## ----- Logs -----
logs: ## Follow web + celery logs
	$(DC) logs -f web celery
logs-web: ## Follow web logs
	$(DC) logs -f web
logs-celery: ## Follow celery logs (tasks + status beat)
	$(DC) logs -f celery
logs-mc: ## Follow fake-mediaconvert logs (transcode jobs)
	$(DC) logs -f fake-mediaconvert
logs-dropbox: ## Follow mock-dropbox logs
	$(DC) logs -f mock-dropbox
logs-keycloak: ## Follow keycloak logs
	$(DC) logs -f keycloak

## ----- Keycloak -----
keycloak-passwords: ## Set test-user passwords (admin@/user@)
	@$(KC) config credentials --server http://localhost:7080 --realm master --user admin --password admin >/dev/null 2>&1
	@$(KC) set-password -r ovs-local --username admin@ovs.local --new-password 'Admin@12345' && echo "admin@ovs.local -> Admin@12345"
	@$(KC) set-password -r ovs-local --username user@ovs.local --new-password 'Test@12345' && echo "user@ovs.local -> Test@12345"

keycloak-pubkey: ## Print the realm public key (paste into docker-compose.harness.yml if needed)
	@curl -s http://localhost:7080/realms/ovs-local | python3 -c "import sys,json;print(json.load(sys.stdin)['public_key'])"

## ----- Testing -----
test-install: ## Install Playwright + Chromium (first time)
	cd $(HARNESS_DIR)/e2e && npm i && npx playwright install chromium

test: ## Run the automated browser e2e (headless)
	cd $(HARNESS_DIR)/e2e && npx playwright test --reporter=line

ui: ## Open a real browser to test the upload UI manually
	cd $(HARNESS_DIR)/e2e && node manual-ui.mjs

pipeline: ## Drive the pipeline via shell (upload -> transcode -> Complete)
	@head -c 4096 /dev/urandom > /tmp/ovs_clip.mp4
	@LINK=$$(curl -s -F "file=@/tmp/ovs_clip.mp4" http://localhost:8090/upload | python3 -c "import sys,json;print(json.load(sys.stdin)['link'])"); \
	printf 'from django.conf import settings\nfrom django.contrib.auth import get_user_model\nfrom ui.models import Collection,Video,VideoFile\nfrom cloudsync import tasks,api\nu=get_user_model().objects.first()\nc=Collection.objects.create(title="mk",owner=u)\nv=Video.objects.create(source_url="%s",title="clip.mp4",collection=c)\nVideoFile.objects.create(s3_object_key=v.get_s3_key(),video_id=v.id,bucket_name=settings.VIDEO_S3_BUCKET)\ntasks.stream_to_s3.apply(args=[v.id]).get()\ntasks.transcode_from_s3.apply(args=[v.id]).get()\nv.refresh_from_db();api.refresh_status(v,v.encode_jobs.latest("created_at"));v.refresh_from_db()\nprint("STATUS:",v.status)\n[print(f.encoding,"->",f.cloudfront_url) for f in v.videofile_set.all()]\n' "$$LINK" \
	| $(DC) exec -T web python manage.py shell 2>/dev/null | grep -E "STATUS:|->"

status: ## Show recent videos and their status
	@$(DC) exec -T web python manage.py shell -c \
		"from ui.models import Video; [print(v.status, '|', v.title) for v in Video.objects.order_by('-created_at')[:8]]" \
		2>/dev/null | grep -vE "Telemetry|pkg_res"

shell: ## Open a Django shell in the web container
	$(DC) exec web python manage.py shell

minio: open ## Open the MinIO console in your browser
open: ## (alias) open MinIO console
	@open http://localhost:9001 2>/dev/null || echo "MinIO console: http://localhost:9001 (minioadmin/minioadmin)"
