export HOST_UID := $(shell id -u)
export HOST_GID := $(shell id -g)

RUN = docker compose run --rm node
V  ?= patch

.PHONY: install dev build typecheck test test-watch coverage npm release site site-shots site-stop

install:
	$(RUN) npm install

dev:
	$(RUN) npm run dev

build:
	$(RUN) npm run build

typecheck:
	$(RUN) npm run typecheck

test:
	$(RUN) npm test

test-watch:
	$(RUN) npm run test:watch

coverage:
	$(RUN) npm run coverage

npm:
	$(RUN) npm $(c)

site:
	docker compose run --rm site

site-shots: build
	site/src/capture/obsidian.sh start

site-stop:
	site/src/capture/obsidian.sh stop

# npm ne fait que monter la version dans le conteneur ; commit et tag restent
# sur l'hôte pour garder l'identité et les clés git de l'utilisateur.
release:
	@test -z "$$(git status --porcelain)" || { echo "Le dépôt a des modifications non commitées." >&2; exit 1; }
	$(RUN) npm version $(V) --no-git-tag-version
	@version=$$(docker compose run --rm -T node node -p "require('./package.json').version") && \
	git add package.json package-lock.json manifest.json versions.json && \
	git commit -m "$$version" && \
	git tag -a "$$version" -m "$$version" && \
	echo "Version $$version prête : git push --follow-tags"
