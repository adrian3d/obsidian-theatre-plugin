export HOST_UID := $(shell id -u)
export HOST_GID := $(shell id -g)

RUN = docker compose run --rm node
V  ?= patch

.PHONY: install dev build typecheck npm release

install:
	$(RUN) npm install

dev:
	$(RUN) npm run dev

build:
	$(RUN) npm run build

typecheck:
	$(RUN) npx tsc --noEmit

npm:
	$(RUN) npm $(c)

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
