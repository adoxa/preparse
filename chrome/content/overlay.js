(function() {
	Components.utils.import("chrome://preparse/content/module.js");
	Components.utils.import("resource://gre/modules/Services.jsm");
	preparse.worker = window.Worker;
	preparse.options = {
		patchImports: !HTMLScriptElement.supports,
		patchPrivate: function() {
			class A {
				#e;
				sete() {
					this.#e = 1;
				}
			}
			class B extends A {
				#e;
				broken() {
					this.#e = 2;
					this.sete();
					return this.#e != 2;
				}
			}
			return new B().broken();
		}(),
	};

	!function() {
		const window = Services.appShell.hiddenDOMWindow;
		function check_error(event) {
			if (event.message.endsWith("resolve is not a function")) {
				preparse.options.addImportResolve = true;
			} else if (event.message.endsWith("export *")) {
				preparse.options.patchExportStar = true;
			}
			event.preventDefault();
		}
		function check(code) {
			const script = window.document.createElement("script");
			script.type = "module";
			script.text = code;
			// Use an arrow function to create a separate function for each
			// check (not really needed on UXP, but is on Firefox, so just in
			// case UXP gets a similar update).
			window.addEventListener("error", event => check_error(event), {once: true});
			window.document.head.appendChild(script);
			script.remove();
		}
		if (preparse.options.patchImports) {
			preparse.options.addImportResolve = true;
		} else {
			// This will error either because resolve is not a function,
			// or undefined is not an import.
			check("import.meta.resolve()");
		}
		// This will error either because it expects nothing before from,
		// or nowhere is unexpected after.
		check("export * as nothing from nowhere");
	}();

	const stringBundle = Services.strings.createBundle("chrome://preparse/locale/menu.properties");
	const getString = stringBundle.GetStringFromName;
	const formatString = stringBundle.formatStringFromName;

	var domain_match, domain_pref;

	function selected_config() {
		var browser = gBrowser.selectedBrowser;
		if (browser != null) {
			return preparse.getConfig(browser);
		}
		return null;
	}

	function update_text() {
		var enabled = get_enabled();
		update_status_text(enabled[0], enabled[1]);
		update_menu(enabled);
	}

	function get_enabled() {
		var cfg = selected_config();
		return cfg == null ? [false, "off"] : [cfg.active, cfg.state];
	}

	function update_menu(enabled) {
		document.getElementById("auto_preparse").setAttribute("checked", enabled[1] == "auto" ? "true" : "false");
		document.getElementById("enable_preparse").setAttribute("checked", enabled[0] === true ? "true" : "false");
		document.getElementById("disable_preparse").setAttribute("checked", enabled[0] === false ? "true" : "false");
	}

	function update_status_text(enabled, state) {
		var str = getString("state." + (state != "auto" && (state == "on") == enabled
							? state : enabled === null ? "auto" : enabled ? "aon" : "aoff"));
		document.getElementById("preparseStatus").label = str;
		str = getString("context." + state);
		document.getElementById("preparseStatus").setAttribute("tooltiptext", str);
	}

	function update_status_show() {
		var collapsed = !preparse.prefs.getBoolPref("showstate");
		document.getElementById("preparseStatus").collapsed = collapsed;
	}

	function popupShowing(event) {
		var item = document.getElementById("preparse-domain-item");
		if (item) {
			var hidden = item.getAttribute("pp_show") != "true";
			item.hidden = item.previousSibling.hidden = hidden;
			item.setAttribute("pp_show", false);
		}
	}

	function toggle(event) {
		var cfg = selected_config();
		if (cfg != null) {
			if (event.button == 2) {
				var menu = document.getElementById("preparse-domain-item");
				if (!menu) {
					return;
				}
				menu.setAttribute("pp_show", true);
				if (cfg.domain) {
					menu.setAttribute("disabled", false);
					var label;
					var domains = preparse.prefs.getCharPref("domains").toLowerCase();
					var re = new RegExp(`(?:^|,)${cfg.domain.replaceAll(".", "\\.")}(?=,|$)`);
					domain_match = re.exec(domains);
					if (domain_match) {
						domain_pref = "domains";
						label = "RemoveDomainFromOn";
					} else {
						domains = preparse.prefs.getCharPref("domains_off").toLowerCase();
						domain_match = re.exec(domains);
						if (domain_match) {
							domain_pref = "domains_off";
							label = "RemoveDomainFromOff";
						} else {
							label = cfg.active ? "AddDomainToOn" : "AddDomainToOff";
							domain_pref = cfg.active ? "domains" : "domains_off";
						}
					}
					label = formatString(label, [cfg.domain], 1);
					menu.setAttribute("label", label);
				}
				return;
			}
			var active = !cfg.active;
			var state = active ? "on" : "off";
			if (preparse.prefs.getCharPref("initstate") == "auto") {
				// off -> on! -> off! -> off
				// on -> off! -> on! -> on
				if (cfg.state == "auto") {
					cfg.active_start = cfg.active;
					cfg.next_state = true;
				} else if (cfg.next_state) {
					cfg.next_state = false;
				} else {
					state = "auto";
					active = cfg.active_start;
					delete cfg.active_start;
				}
			}
			cfg.active = active;
			cfg.state = state;
			update_text();
		}
	}

	function domainCommand() {
		var cfg = selected_config();
		var domains = preparse.prefs.getCharPref(domain_pref).toLowerCase();
		if (domain_match) {
			var len = domain_match[0].length;
			if (domain_match.index == 0) {
				++len;
			}
			domains = domains.slice(0, domain_match.index)
					  + domains.slice(domain_match.index + len);
		} else {
			if (domains != "") {
				domains += ",";
			}
			domains += cfg.domain;
		}
		preparse.prefs.setCharPref(domain_pref, domains);
	}

	function set_active(active) {
		var cfg = selected_config();
		if (cfg != null) {
			cfg.active = active;
			cfg.state = active === null ? "auto" : active ? "on" : "off";
			update_text();
		}
	}

	function disable() {
		set_active(false);
	}

	function enable() {
		set_active(true);
	}

	function auto() {
		set_active(null);
	}

	var activationObserver = {
		observe: function(subject, topic, data) {
			if (topic == "preparse-active-changed") {
				update_text();
			} else if (topic == "preparse-show-changed") {
				update_status_show();
			}
		}
	};

	function load() {
		hookup_tabs();
		document.getElementById("preparseStatus").addEventListener("click", toggle, false);
		document.getElementById("auto_preparse").addEventListener("command", auto, false);
		document.getElementById("enable_preparse").addEventListener("command", enable, false);
		document.getElementById("disable_preparse").addEventListener("command", disable, false);
		update_text();
		update_status_show();
		Services.obs.addObserver(activationObserver, "preparse-active-changed", false);
		Services.obs.addObserver(activationObserver, "preparse-show-changed", false);
		// Iceape-UXP creates its own menu.
		var domainItem = document.getElementById("preparse-domain-item");
		if (!domainItem) {
			var menu = document.getElementById("toolbar-context-menu");
			if (menu) {
				menu.appendChild(document.createElement("menuseparator"));
				domainItem = document.createElement("menuitem");
				domainItem.setAttribute("id", "preparse-domain-item");
				domainItem.setAttribute("disabled", true);
				menu.appendChild(domainItem);
				menu.addEventListener("popupshowing", popupShowing, false);
			}
		}
		if (domainItem) {
			domainItem.setAttribute("label", getString("AddRemoveDomain"));
			domainItem.addEventListener("command", domainCommand, false);
		}
	}

	function unload() {
		var container = gBrowser.tabContainer;
		container.childNodes.forEach(c => preparse.remove(gBrowser.getBrowserForTab(c)));
		container.removeEventListener("TabOpen", tabOpen, false);
		container.removeEventListener("TabClose", tabClose, false);
		container.removeEventListener("TabSelect", tabSelect, false);
		Services.obs.removeObserver(activationObserver, "preparse-active-changed", false);
		Services.obs.removeObserver(activationObserver, "preparse-show-changed", false);
		var menu = document.getElementById("toolbar-context-menu");
		if (menu) {
			document.getElementById("preparse-domain-item").remove();
			menu.removeEventListener("popupshowing", popupShowing, false);
		}
	}

	function tabOpen(event) {
		var browser = gBrowser.getBrowserForTab(event.target);
		var cfg;
		if (preparse.prefs.getBoolPref("copystate")) {
			cfg = selected_config();
		}
		preparse.add(browser, cfg);
	}

	function tabClose(event) {
		var browser = gBrowser.getBrowserForTab(event.target);
		preparse.remove(browser);
	}

	function tabSelect(event) {
		update_text();
	}

	function hookup_tabs() {
		var container = gBrowser.tabContainer;
		if (container) {
			container.addEventListener("TabOpen", tabOpen, false);
			container.addEventListener("TabClose", tabClose, false);
			container.addEventListener("TabSelect", tabSelect, false);
			container.childNodes.forEach(c => preparse.add(gBrowser.getBrowserForTab(c)));
		}
	}

	function error(event) {
		var cfg = selected_config();
		if (cfg?.state == "auto" && !cfg.active) {
			if (event.message.startsWith("TypeError: this['#") ||
				event.message.includes("import.meta.resolve") ||
				event.message.includes("missing keyword 'from' after export") ||
				event.error == "Preparse reload")
			{
				cfg.reload = cfg.active = true;
				update_text();
				event.target.location.reload();
			}
		}
	}

	window.addEventListener("load", load, false);
	window.addEventListener("unload", unload, false);
	window.addEventListener("error", error, false);
})();
