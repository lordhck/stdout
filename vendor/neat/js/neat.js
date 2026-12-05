/*! neat.js 0.1.0 */
(function (root, doc) {
    "use strict";

    var VERSION = "0.1.0";
    var KEY = "theme";
    var MODES = ["system", "light", "dark"];
    var FLASH_MS = 1400;
    var html = doc.documentElement;
    var mq = root.matchMedia ? root.matchMedia("(prefers-color-scheme: dark)") : null;
    var calm = root.matchMedia ? root.matchMedia("(prefers-reduced-motion: reduce)") : null;

    function read() {
        try {
            var v = root.localStorage.getItem(KEY);
            return MODES.indexOf(v) > -1 ? v : "system";
        } catch (e) {
            return "system";
        }
    }

    function write(v) {
        try {
            if (v === "system") {
                root.localStorage.removeItem(KEY);
            } else {
                root.localStorage.setItem(KEY, v);
            }
        } catch (e) {}
    }

    var mode = read();

    function isDark() {
        return mode === "dark" || (mode === "system" && !!(mq && mq.matches));
    }

    function each(selector, fn) {
        var list = doc.querySelectorAll(selector);
        for (var i = 0; i < list.length; i++) {
            fn(list[i]);
        }
    }

    function apply() {
        html.classList.toggle("dark", isDark());
        sync();
    }

    function sync() {
        var dark = isDark();
        each("[data-neat-toggle], #dark-mode", function (el) {
            if (el.type === "checkbox") {
                el.checked = dark;
            } else {
                el.setAttribute("aria-checked", dark ? "true" : "false");
            }
        });
        each(".theme-value", function (el) {
            el.textContent = mode;
        });
        try {
            doc.dispatchEvent(new CustomEvent("neat:theme", { detail: { mode: mode, dark: dark } }));
        } catch (e) {}
    }

    var shown = null;
    var running = null;

    function noop() {}

    function instant(fn) {
        html.classList.add("neat-switching");
        fn();
        void html.offsetWidth;
        root.requestAnimationFrame(function () {
            root.requestAnimationFrame(function () {
                if (!running) {
                    html.classList.remove("neat-switching");
                }
            });
        });
    }

    function render() {
        if (running) {
            return;
        }
        if (isDark() === shown) {
            apply();
            return;
        }
        if (!doc.startViewTransition || (calm && calm.matches)) {
            instant(apply);
            shown = isDark();
            return;
        }
        html.classList.add("neat-switching");
        running = doc.startViewTransition(function () {
            apply();
            shown = isDark();
        });
        running.ready.catch(noop);
        running.updateCallbackDone.catch(noop);
        running.finished.then(done, done);
    }

    function done() {
        running = null;
        html.classList.remove("neat-switching");
        render();
    }

    function set(next) {
        if (MODES.indexOf(next) < 0) {
            return;
        }
        mode = next;
        write(next);
        sync();
        render();
    }

    function cycle() {
        set(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
    }

    function legacyCopy(text) {
        return new Promise(function (resolve, reject) {
            var ta = doc.createElement("textarea");
            ta.value = text;
            ta.setAttribute("readonly", "");
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            doc.body.appendChild(ta);
            ta.select();
            var ok = false;
            try {
                ok = doc.execCommand("copy");
            } catch (e) {}
            doc.body.removeChild(ta);
            if (ok) {
                resolve();
            } else {
                reject(new Error("copy failed"));
            }
        });
    }

    function copy(text) {
        if (root.navigator.clipboard && root.isSecureContext) {
            return root.navigator.clipboard.writeText(text).catch(function () {
                return legacyCopy(text);
            });
        }
        return legacyCopy(text);
    }

    var COPY = ".copy, .sum, .term.inline button, [data-copy], [data-copy-target]";

    function textOf(el) {
        return el ? el.textContent : null;
    }

    function source(btn) {
        if (btn.hasAttribute("data-copy")) {
            return btn.getAttribute("data-copy");
        }
        var target = btn.getAttribute("data-copy-target");
        if (target) {
            return textOf(doc.querySelector(target));
        }
        if (btn.classList.contains("sum")) {
            return textOf(btn.querySelector("code"));
        }
        var inline = btn.closest(".term.inline");
        if (inline) {
            return textOf(inline.querySelector("code"));
        }
        var block = btn.closest(".code, .term");
        if (block) {
            return textOf(block.querySelector("pre") || block.querySelector("code"));
        }
        return null;
    }

    function flash(btn) {
        var swap = !!btn.closest(".term.inline") && !btn.classList.contains("copy");
        var cls = btn.classList.contains("copy") ? "ok" : "copied";
        if (swap && btn.getAttribute("data-neat-label") === null) {
            btn.setAttribute("data-neat-label", btn.textContent);
        }
        clearTimeout(btn.neatTimer);
        btn.classList.add(cls);
        if (swap) {
            btn.textContent = "";
        }
        btn.neatTimer = setTimeout(function () {
            btn.classList.remove(cls);
            if (swap) {
                btn.textContent = btn.getAttribute("data-neat-label");
            }
        }, FLASH_MS);
    }

    function setMenu(header, open) {
        header.classList.toggle("menu-open", open);
        var btn = header.querySelector(".menu-button");
        if (btn) {
            btn.setAttribute("aria-expanded", open ? "true" : "false");
        }
    }

    function closeMenus(except) {
        each("header.menu-open", function (h) {
            if (h !== except) {
                setMenu(h, false);
            }
        });
    }

    function flip(sw) {
        var on = sw.getAttribute("aria-checked") !== "true";
        if (sw.hasAttribute("data-neat-toggle")) {
            set(on ? "dark" : "light");
        } else {
            sw.setAttribute("aria-checked", on ? "true" : "false");
        }
        sw.dispatchEvent(new CustomEvent("neat:switch", { bubbles: true, detail: { checked: on } }));
    }

    function onClick(e) {
        var t = e.target;
        if (!t.closest) {
            return;
        }
        var open = t.closest("header.menu-open");
        closeMenus(open);
        var sw = t.closest('[role="switch"]');
        if (sw && !sw.disabled) {
            flip(sw);
            return;
        }
        var menu = t.closest(".menu-button");
        if (menu) {
            var header = menu.closest("header");
            if (header) {
                setMenu(header, !header.classList.contains("menu-open"));
            }
            return;
        }
        var btn = t.closest(COPY);
        if (btn) {
            var text = source(btn);
            if (text !== null) {
                copy(text).then(function () {
                    flash(btn);
                }, function () {});
            }
            return;
        }
        if (t.closest("[data-neat-cycle], #theme-cycle")) {
            cycle();
            return;
        }
        if (t.closest("header nav a")) {
            closeMenus();
        }
    }

    function onChange(e) {
        var t = e.target;
        if (t.matches && t.matches("[data-neat-toggle], #dark-mode")) {
            set(t.checked ? "dark" : "light");
        }
    }

    function onKey(e) {
        if (e.key === "Escape") {
            closeMenus();
        }
    }

    function onSystem() {
        if (mode === "system") {
            render();
        }
    }

    function onStorage(e) {
        if (e.key === KEY || e.key === null) {
            mode = read();
            if (!running) {
                instant(apply);
                shown = isDark();
            }
        }
    }

    html.classList.toggle("dark", isDark());
    shown = isDark();

    function init() {
        apply();
        doc.addEventListener("click", onClick);
        doc.addEventListener("change", onChange);
        doc.addEventListener("keydown", onKey);
        root.addEventListener("storage", onStorage);
        if (mq) {
            if (mq.addEventListener) {
                mq.addEventListener("change", onSystem);
            } else if (mq.addListener) {
                mq.addListener(onSystem);
            }
        }
    }

    if (doc.readyState === "loading") {
        doc.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

    root.neat = {
        version: VERSION,
        copy: copy,
        theme: {
            get: function () {
                return mode;
            },
            set: set,
            cycle: cycle,
            isDark: isDark
        }
    };
})(window, document);
