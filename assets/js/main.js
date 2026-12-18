/* Bohn's Blog — reading enhancements (no dependencies) */
(function () {
  "use strict";

  /* ---------- Code copy buttons ---------- */

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error("copy failed"));
      } catch (err) {
        document.body.removeChild(ta);
        reject(err);
      }
    });
  }

  function initCopyButtons() {
    // Wrap bare <pre> blocks (indented markdown code) so they scroll and copy like highlighted blocks.
    var pres = document.querySelectorAll(".prose pre");
    Array.prototype.forEach.call(pres, function (pre) {
      if (pre.closest(".highlight") || pre.classList.contains("mermaid")) return;
      var wrap = document.createElement("div");
      wrap.className = "highlight";
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
    });

    var blocks = document.querySelectorAll(".prose .highlight");
    Array.prototype.forEach.call(blocks, function (block) {
      var pre = block.querySelector("pre");
      if (!pre) return;

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-btn";
      btn.textContent = "复制";
      btn.setAttribute("aria-label", "复制代码");
      block.appendChild(btn);

      var timer = null;

      function feedback(text, state) {
        window.clearTimeout(timer);
        btn.textContent = text;
        btn.classList.toggle("is-copied", state === "ok");
        btn.classList.toggle("is-failed", state === "fail");
        timer = window.setTimeout(function () {
          btn.textContent = "复制";
          btn.classList.remove("is-copied", "is-failed");
        }, 1800);
      }

      btn.addEventListener("click", function () {
        var code = pre.textContent.replace(/\s+$/, "");
        copyText(code).then(
          function () { feedback("已复制", "ok"); },
          function () { feedback("复制失败", "fail"); }
        );
      });
    });
  }

  /* ---------- Desktop TOC scroll-spy ---------- */

  function initTocSpy() {
    var toc = document.querySelector(".post-toc");
    if (!toc) return;
    var box = toc.querySelector(".toc-sticky");
    var links = Array.prototype.slice.call(toc.querySelectorAll('a[href^="#"]'));
    if (!links.length) return;

    var pairs = [];
    links.forEach(function (link) {
      var raw = link.getAttribute("href").slice(1);
      var id = raw;
      try { id = decodeURIComponent(raw); } catch (e) { /* keep raw */ }
      var heading = document.getElementById(id) || document.getElementById(raw);
      if (heading) pairs.push({ link: link, heading: heading });
    });
    if (!pairs.length) return;

    var activeLink = null;

    function update() {
      var offset = 120;
      var current = pairs[0];
      for (var i = 0; i < pairs.length; i++) {
        if (pairs[i].heading.getBoundingClientRect().top - offset <= 0) {
          current = pairs[i];
        } else {
          break;
        }
      }
      var doc = document.documentElement;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) {
        current = pairs[pairs.length - 1];
      }
      if (current.link !== activeLink) {
        if (activeLink) activeLink.classList.remove("is-active");
        activeLink = current.link;
        activeLink.classList.add("is-active");
        if (box) {
          var top = activeLink.offsetTop;
          var bottom = top + activeLink.offsetHeight;
          if (top < box.scrollTop || bottom > box.scrollTop + box.clientHeight) {
            box.scrollTop = Math.max(0, top - box.clientHeight / 2);
          }
        }
      }
    }

    var ticking = false;
    window.addEventListener("scroll", function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(function () {
          update();
          ticking = false;
        });
      }
    }, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  /* ---------- Mobile TOC: close after picking a heading ---------- */

  function initMobileToc() {
    var details = document.querySelector(".toc-mobile");
    if (!details) return;
    details.addEventListener("click", function (event) {
      var target = event.target;
      if (target && target.closest && target.closest('a[href^="#"]')) {
        details.open = false;
      }
    });
  }

  /* ---------- External links open in a new tab ---------- */

  function initExternalLinks() {
    var links = document.querySelectorAll('.prose a[href^="http"]');
    Array.prototype.forEach.call(links, function (link) {
      try {
        if (new URL(link.href, window.location.href).origin !== window.location.origin) {
          link.target = "_blank";
          link.rel = "noopener noreferrer";
        }
      } catch (e) { /* ignore malformed URLs */ }
    });
  }

  /* ---------- Search page ---------- */

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function appendHighlighted(parent, text, terms) {
    if (!text) return;
    var sorted = terms.slice().sort(function (a, b) { return b.length - a.length; });
    var re;
    try {
      re = new RegExp("(" + sorted.map(escapeRegExp).join("|") + ")", "gi");
    } catch (e) {
      parent.appendChild(document.createTextNode(text));
      return;
    }
    var parts = text.split(re);
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      if (i % 2 === 1) {
        var mark = document.createElement("mark");
        mark.textContent = parts[i];
        parent.appendChild(mark);
      } else {
        parent.appendChild(document.createTextNode(parts[i]));
      }
    }
  }

  function makeSnippet(content, terms) {
    if (!content) return "";
    var lower = content.toLowerCase();
    var first = -1;
    for (var i = 0; i < terms.length; i++) {
      var pos = lower.indexOf(terms[i]);
      if (pos !== -1 && (first === -1 || pos < first)) first = pos;
    }
    if (first === -1) {
      return content.length > 110 ? content.slice(0, 110) + "…" : content;
    }
    var start = Math.max(0, first - 36);
    var end = Math.min(content.length, first + 112);
    return (start > 0 ? "…" : "") + content.slice(start, end) + (end < content.length ? "…" : "");
  }

  function initSearch() {
    var wrap = document.querySelector(".search-wrap");
    if (!wrap) return;
    var input = document.getElementById("search-input");
    var resultsEl = document.getElementById("search-results");
    var statusEl = document.getElementById("search-status");
    var emptyEl = document.getElementById("search-empty");
    var suggestEl = document.getElementById("search-suggest");
    if (!input || !resultsEl || !statusEl) return;

    var index = null;
    var debounceTimer = null;

    function showIdle() {
      resultsEl.textContent = "";
      if (emptyEl) emptyEl.hidden = true;
      if (suggestEl) suggestEl.hidden = false;
      if (index) {
        statusEl.textContent = "共收录 " + index.length + " 篇笔记，输入关键词开始搜索。";
      }
    }

    function renderHits(hits, terms, query) {
      resultsEl.textContent = "";
      if (suggestEl) suggestEl.hidden = true;

      if (!hits.length) {
        if (emptyEl) emptyEl.hidden = false;
        statusEl.textContent = "没有找到与“" + query + "”相关的文章";
        return;
      }
      if (emptyEl) emptyEl.hidden = true;
      statusEl.textContent = "找到 " + hits.length + " 篇相关文章" + (hits.length > 30 ? "（显示前 30 篇）" : "");

      var frag = document.createDocumentFragment();
      hits.slice(0, 30).forEach(function (hit) {
        var item = hit.item;
        var row = document.createElement("article");
        row.className = "post-row";

        var time = document.createElement("time");
        time.className = "post-row-date";
        time.dateTime = item.date;
        time.textContent = item.date;

        var main = document.createElement("div");
        main.className = "post-row-main";

        var h3 = document.createElement("h3");
        h3.className = "post-row-title";
        var link = document.createElement("a");
        link.href = item.url;
        appendHighlighted(link, item.title, terms);
        h3.appendChild(link);
        main.appendChild(h3);

        var meta = document.createElement("div");
        meta.className = "post-row-meta";
        var cats = item.categories || [];
        cats.forEach(function (cat, idx) {
          if (idx) {
            var sep = document.createElement("span");
            sep.className = "meta-sep";
            sep.textContent = "·";
            meta.appendChild(sep);
          }
          var c = document.createElement("span");
          c.className = "meta-cat";
          c.textContent = cat;
          meta.appendChild(c);
        });
        var tagText = (item.tags || []).slice(0, 3).map(function (t) { return "#" + t; }).join(" ");
        if (tagText) {
          if (cats.length) {
            var sep2 = document.createElement("span");
            sep2.className = "meta-sep";
            sep2.textContent = "·";
            meta.appendChild(sep2);
          }
          var tagsEl = document.createElement("span");
          tagsEl.textContent = tagText;
          meta.appendChild(tagsEl);
        }
        if (meta.childNodes.length) main.appendChild(meta);

        var snippetText = makeSnippet(item.content, terms);
        if (snippetText) {
          var p = document.createElement("p");
          p.className = "post-row-snippet";
          appendHighlighted(p, snippetText, terms);
          main.appendChild(p);
        }

        row.appendChild(time);
        row.appendChild(main);
        frag.appendChild(row);
      });
      resultsEl.appendChild(frag);
    }

    function runSearch() {
      if (!index) return;
      var query = input.value.trim();
      if (!query) {
        showIdle();
        return;
      }
      var terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      var hits = [];
      for (var i = 0; i < index.length; i++) {
        var item = index[i];
        var hay = item._title + " " + item._cats + " " + item._tags + " " + item._content;
        var score = 0;
        var matched = true;
        for (var j = 0; j < terms.length; j++) {
          var term = terms[j];
          if (hay.indexOf(term) === -1) {
            matched = false;
            break;
          }
          if (item._title.indexOf(term) !== -1) score += 12;
          if (item._cats.indexOf(term) !== -1 || item._tags.indexOf(term) !== -1) score += 5;
          var pos = item._content.indexOf(term);
          if (pos !== -1) {
            score += 1;
            var from = pos + term.length;
            var count = 1;
            while (count < 4) {
              var next = item._content.indexOf(term, from);
              if (next === -1) break;
              count++;
              from = next + term.length;
            }
            score += count;
          }
        }
        if (matched) hits.push({ item: item, score: score });
      }
      hits.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        if (a.item.date === b.item.date) return 0;
        return a.item.date < b.item.date ? 1 : -1;
      });
      renderHits(hits, terms, query);
    }

    input.addEventListener("input", function () {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(runSearch, 120);
    });

    if (suggestEl) {
      suggestEl.addEventListener("click", function (event) {
        var btn = event.target.closest ? event.target.closest("button[data-q]") : null;
        if (!btn) return;
        input.value = btn.getAttribute("data-q");
        runSearch();
        input.focus();
      });
    }

    document.addEventListener("keydown", function (event) {
      var tag = (event.target && event.target.tagName) || "";
      var typing = tag === "INPUT" || tag === "TEXTAREA" || (event.target && event.target.isContentEditable);
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        input.focus();
        input.select();
      } else if (event.key === "Escape" && document.activeElement === input) {
        if (input.value) {
          input.value = "";
          runSearch();
        } else {
          input.blur();
        }
      }
    });

    fetch(wrap.getAttribute("data-index-url") || "/index.json")
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        index = data.map(function (item) {
          return {
            title: item.title || "",
            url: item.url || "",
            date: item.date || "",
            categories: item.categories || [],
            tags: item.tags || [],
            content: item.content || "",
            _title: (item.title || "").toLowerCase(),
            _cats: (item.categories || []).join(" ").toLowerCase(),
            _tags: (item.tags || []).join(" ").toLowerCase(),
            _content: (item.content || "").toLowerCase()
          };
        });
        if (input.value.trim()) runSearch();
        else showIdle();
      })
      .catch(function () {
        statusEl.textContent = "文章索引加载失败，请刷新页面重试。";
      });
  }

  /* ---------- Boot ---------- */

  function boot() {
    initCopyButtons();
    initTocSpy();
    initMobileToc();
    initExternalLinks();
    initSearch();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
