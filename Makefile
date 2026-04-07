# picgen-mcp — Makefile
#
# Targets:
#   install             Install dependencies and build
#   build               Compile TypeScript → dist/
#   test                Build + run all tests
#   dev                 Watch mode (recompile on change)
#   start               Run the MCP server (stdio)
#   lint                Type-check without emitting
#   clean               Remove build artifacts
#   register            Register MCP server in Claude Code config (~/.claude.json)
#   unregister          Remove MCP server from Claude Code config
#   register-desktop    Register MCP server in Claude Desktop config
#   unregister-desktop  Remove MCP server from Claude Desktop config
#   register-all        Register in both Claude Code and Claude Desktop
#   unregister-all      Unregister from both
#   inspect             Run MCP inspector for interactive testing
#   plugin              Build and bundle the Cowork plugin
#   plugin-pkg          Package plugin as installable .plugin file
#   help                Show this help

.PHONY: install build test dev start lint clean register unregister \
	register-desktop unregister-desktop register-all unregister-all \
	inspect plugin plugin-pkg help

# ─── Configuration ────────────────────────────────────────────────────────────

NODE        := node
NPM         := npm
NPX         := npx
TSC         := $(NPX) tsc
PROJECT_DIR := $(shell pwd)
DIST_DIR    := $(PROJECT_DIR)/dist
ENTRY       := $(DIST_DIR)/index.js
SERVER_NAME := picgen
PLUGIN_DIR  := $(PROJECT_DIR)/plugin
PLUGIN_OUT  := $(PROJECT_DIR)/picgen.plugin

# Claude config paths (platform-dependent).
#   CLAUDE_CODE_CONFIG    — used by the `claude` CLI and Claude Code IDE
#   CLAUDE_DESKTOP_CONFIG — used by the Claude Desktop app
UNAME_S := $(shell uname -s)
ifeq ($(UNAME_S),Darwin)
  CLAUDE_DESKTOP_CONFIG := $(HOME)/Library/Application Support/Claude/claude_desktop_config.json
  CLAUDE_CODE_CONFIG := $(HOME)/.claude.json
else ifeq ($(UNAME_S),Linux)
  CLAUDE_DESKTOP_CONFIG := $(HOME)/.config/Claude/claude_desktop_config.json
  CLAUDE_CODE_CONFIG := $(HOME)/.claude.json
else
  CLAUDE_DESKTOP_CONFIG := $(APPDATA)/Claude/claude_desktop_config.json
  CLAUDE_CODE_CONFIG := $(USERPROFILE)/.claude.json
endif

# ─── Targets ──────────────────────────────────────────────────────────────────

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

install: ## Install dependencies and build
	$(NPM) install
	$(MAKE) build

build: ## Compile TypeScript to dist/
	$(TSC)

test: build ## Build and run all tests
	$(NODE) --test $(DIST_DIR)/test/*.test.js

dev: ## Watch mode — recompile on file change
	$(TSC) --watch

start: build ## Run the MCP server (stdio transport)
	$(NODE) $(ENTRY)

lint: ## Type-check without emitting files
	$(TSC) --noEmit

clean: ## Remove build artifacts and node_modules
	rm -rf $(DIST_DIR) node_modules

register: build ## Register MCP server in Claude Code config
	@echo '{"mcpServers":{"$(SERVER_NAME)":{"command":"$(NODE)","args":["$(ENTRY)"]}}}' | \
		$(NODE) -e '\
		const fs=require("fs"),path=require("path"); \
		const p="$(CLAUDE_CODE_CONFIG)"; \
		const patch=JSON.parse(require("fs").readFileSync("/dev/stdin","utf8")); \
		let cfg={}; try{cfg=JSON.parse(fs.readFileSync(p,"utf8"))}catch{} \
		cfg.mcpServers=cfg.mcpServers||{}; \
		Object.assign(cfg.mcpServers,patch.mcpServers); \
		fs.mkdirSync(path.dirname(p),{recursive:true}); \
		fs.writeFileSync(p,JSON.stringify(cfg,null,2)); \
		console.log("Registered $(SERVER_NAME) in "+p);'

unregister: ## Remove MCP server from Claude Code config
	@$(NODE) -e '\
		const fs=require("fs"); \
		const p="$(CLAUDE_CODE_CONFIG)"; \
		let cfg={}; try{cfg=JSON.parse(fs.readFileSync(p,"utf8"))}catch{process.exit(0)} \
		if(cfg.mcpServers&&cfg.mcpServers["$(SERVER_NAME)"]){ \
			delete cfg.mcpServers["$(SERVER_NAME)"]; \
			fs.writeFileSync(p,JSON.stringify(cfg,null,2)); \
			console.log("Unregistered $(SERVER_NAME) from "+p); \
		}else{console.log("$(SERVER_NAME) not found in "+p)}'

register-desktop: build ## Register MCP server in Claude Desktop config
	@echo '{"mcpServers":{"$(SERVER_NAME)":{"command":"$(NODE)","args":["$(ENTRY)"]}}}' | \
		$(NODE) -e '\
		const fs=require("fs"),path=require("path"); \
		const p=process.env.PICGEN_CLAUDE_DESKTOP_CONFIG||"$(CLAUDE_DESKTOP_CONFIG)"; \
		const patch=JSON.parse(fs.readFileSync("/dev/stdin","utf8")); \
		let cfg={}; try{cfg=JSON.parse(fs.readFileSync(p,"utf8"))}catch{} \
		cfg.mcpServers=cfg.mcpServers||{}; \
		Object.assign(cfg.mcpServers,patch.mcpServers); \
		fs.mkdirSync(path.dirname(p),{recursive:true}); \
		fs.writeFileSync(p,JSON.stringify(cfg,null,2)); \
		console.log("Registered $(SERVER_NAME) in "+p); \
		console.log("Restart Claude Desktop for the change to take effect.");'

unregister-desktop: ## Remove MCP server from Claude Desktop config
	@$(NODE) -e '\
		const fs=require("fs"); \
		const p=process.env.PICGEN_CLAUDE_DESKTOP_CONFIG||"$(CLAUDE_DESKTOP_CONFIG)"; \
		let cfg={}; try{cfg=JSON.parse(fs.readFileSync(p,"utf8"))}catch{process.exit(0)} \
		if(cfg.mcpServers&&cfg.mcpServers["$(SERVER_NAME)"]){ \
			delete cfg.mcpServers["$(SERVER_NAME)"]; \
			fs.writeFileSync(p,JSON.stringify(cfg,null,2)); \
			console.log("Unregistered $(SERVER_NAME) from "+p); \
		}else{console.log("$(SERVER_NAME) not found in "+p)}'

register-all: register register-desktop ## Register in both Claude Code and Claude Desktop

unregister-all: unregister unregister-desktop ## Unregister from both

inspect: build ## Run MCP inspector for interactive testing
	$(NPX) @modelcontextprotocol/inspector $(NODE) $(ENTRY)

plugin: build ## Build and bundle the Cowork plugin (esbuild single-file)
	@echo "Bundling server into plugin/server/index.mjs..."
	@mkdir -p $(PLUGIN_DIR)/server
	@$(NPX) esbuild $(DIST_DIR)/index.js \
		--bundle --platform=node --target=node18 --format=esm \
		--banner:js="import { createRequire } from 'module'; const require = createRequire(import.meta.url);" \
		--outfile=$(PLUGIN_DIR)/server/index.mjs
	@echo "Plugin built at $(PLUGIN_DIR)"

plugin-pkg: plugin ## Package plugin as installable .plugin file
	@rm -f /tmp/picgen.plugin
	@cd $(PLUGIN_DIR) && zip -r /tmp/picgen.plugin \
		.claude-plugin/plugin.json \
		.mcp.json \
		README.md \
		skills/ \
		server/index.mjs \
		-x "*.DS_Store"
	@cp /tmp/picgen.plugin $(PLUGIN_OUT)
	@echo "Plugin packaged: $(PLUGIN_OUT)"
