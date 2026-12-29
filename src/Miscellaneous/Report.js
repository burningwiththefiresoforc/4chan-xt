import Redirect from "../Archive/Redirect";
import $ from "../platform/$";
import ReportPage from './Report/ArchiveReport.html';
import CSS from "../css/CSS";
import { Conf, d, doc, g } from "../globals/globals";

/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */

const Report = {
  init() {
    let match = location.search.match(/\bno=(\d+)/);
    if (!match) return;
    this.postID = +match[1];
    $.ready(this.ready);
  },

  ready() {
    $.addStyle(CSS.report);

    // Running inside the inline report iframe
    if (window.parent !== window) {
      $.addStyle('body { background: none !important; }');
    }

    if (Conf['Archive Report']) Report.archive();

    const message = $('h3');
    // Stay open if there are archive report results to read
        // Stay open if there are archive report results to read
    if (message && /Report submitted!/.test(message.textContent) && !location.hash.startsWith('#archiveresults=')) {
      setTimeout(() => {
        if (window.parent !== window) {
          window.parent.postMessage(`reported ${Report.postID}`, '*'); // inline window
        } else {
          window.close(); // popup
        }
      }, 3000);
    }

    const fitBody = () => Report.fit('body');
    new MutationObserver(fitBody).observe(d.body, {
      childList:  true,
      attributes: true,
      subtree:    true
    });
    fitBody();
  },

  fit(selector) {
    let el = $(selector, doc);
    if (!el || getComputedStyle(el).visibility === 'hidden') return;
    const dy = (el.getBoundingClientRect().bottom - doc.clientHeight) + 8;
    if (dy > 0) window.resizeBy(0, dy);
  },

  archive() {
    let match, urls;
    if (!(urls = Redirect.report(g.BOARD.ID)).length) return;

    const form    = $('form');
    const types   = $.id('reportTypes');
    const message = $('h3');

    const fieldset = $.el('fieldset', {
      id: 'archive-report',
      hidden: true
    },
      { innerHTML: ReportPage });
    const enabled = $('#archive-report-enabled', fieldset);
    const reason  = $('#archive-report-reason',  fieldset);
    const submit  = $('#archive-report-submit',  fieldset);

    $.on(enabled, 'change', function() {
      reason.disabled = !this.checked;
    });

    if (form && types) {
      fieldset.hidden = !$('[value="31"]', types).checked;
      $.on(types, 'change', (e) => {
        fieldset.hidden = e.target.value !== '31';
        Report.fit('body');
      });
      $.after(types, fieldset);
      Report.fit('body');
      $.one(form, 'submit', function(e) {
        if (!fieldset.hidden && enabled.checked) {
          e.preventDefault();
          Report.archiveSubmit(urls, reason.value, results => {
            this.action = '#archiveresults=' + encodeURIComponent(JSON.stringify(results));
            return this.submit();
          });
        }
      });
    } else if (message) {
      fieldset.hidden = /Report submitted!/.test(message.textContent);
      $.on(enabled, 'change', function() { submit.hidden = !this.checked; });
      $.after(message, fieldset);
      $.on(submit, 'click', () => Report.archiveSubmit(urls, reason.value, Report.archiveResults));
    }

    if (match = location.hash.match(/^#archiveresults=(.*)$/)) {
      try {
        Report.archiveResults(JSON.parse(decodeURIComponent(match[1])));
      } catch (error) {}
    }
  },

  archiveSubmit(urls, reason, cb) {
    const form = $.formData({
      board:  g.BOARD.ID,
      num:    Report.postID,
      reason
    });
    const results = [];
    for (const [name, url] of urls) {
      $.ajax(url, {
        onloadend() {
          results.push([name, this.response || {error: ''}]);
          if (results.length === urls.length) cb(results);
        },
        form
      });
    }
  },

  archiveResults(results) {
    const fieldset = $.id('archive-report');
    for (const [name, response] of results) {
      const line = $.el('h3', {className: 'archive-report-response'});
      if ('success' in response) {
        $.addClass(line, 'archive-report-success');
        line.textContent = `${name}: ${response.success}`;
      } else {
        $.addClass(line, 'archive-report-error');
        line.textContent = `${name}: ${response.error || 'Error reporting post.'}`;
      }
      fieldset ? $.before(fieldset, line) : $.add(d.body, line);
    }
  }
};
export default Report;
