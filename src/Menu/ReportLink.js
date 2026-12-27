import { g, Conf, d } from "../globals/globals";
import $ from "../platform/$";
import UI from "../General/UI";
import Header from "../General/Header";
import Menu from "./Menu";

var ReportLink = {
  init() {
    if (!['index', 'thread'].includes(g.VIEW) || !Conf.Menu || !Conf['Report Link']) return;

    const a = $.el('a', {
      className: 'report-link',
      href: 'javascript:;',
      textContent: 'Report'
    });
    $.on(a, 'click', ReportLink.report);

    Menu.menu.addEntry({ el: a, order: 10, open(post) {
        ReportLink.post = post;
        ReportLink.url = `//sys.${location.hostname.split('.')[1]}.org/${post.board}/imgboard.php?mode=report&no=${post}`;
        ReportLink.dims = d.cookie.indexOf('pass_enabled=1') >= 0
          ? { width: '350px', height: '275px' } : { width: '400px', height: '550px' };
        return true;
      }
    });
  },

  report() {
    ReportLink.close();
    const {post, url, dims} = ReportLink;

    if (!Conf['Inline Report']) {
      const set = `toolbar=0,scrollbars=1,location=0,status=1,menubar=0,resizable=1,width=${parseInt(dims.width, 10)},height=${parseInt(dims.height, 10)}`;
      window.open(url, Date.now(), set);
      return;
    }

    const dialog = UI.dialog('inline-report', { innerHTML:
      '<div class="move">' +
      '<a href="javascript:;" class="jump" title="Jump to post">→</a>' +
      '<a href="javascript:;" class="close" title="Close">×</a></div>'
    });
    if (!dialog.style.top && !dialog.style.bottom) {
      Object.assign(dialog.style, { top: '50px', right: '0px' });
    }
    const iframe = $.el('iframe', { src: url });
    $.extend(iframe.style, { ...dims, border: 'none' });
    $('.move', dialog).prepend(`Report Post No.${post.ID}`);

    $.on($('.jump', dialog), 'click', () => Header.scrollTo(post.nodes.root));
    $.on($('.close', dialog), 'click', ReportLink.close);
    $.on($('.move', dialog), 'mousedown', ReportLink.dragStart);
    $.on(window, 'message', ReportLink.message);

    $.add(dialog, iframe);
    $.add(d.body, dialog);
    Object.assign(ReportLink, { dialog, iframe, reportedID: post.ID });
  },

  close() {
    if (!ReportLink.dialog) return;
    ReportLink.dragEnd();
    $.off(window, 'message', ReportLink.message);
    $.rm(ReportLink.dialog);
    delete ReportLink.dialog;
    delete ReportLink.iframe;
  },

  message(e) {
    const origin = new URL(ReportLink.iframe.src, location.href).origin;
    if (e.origin === origin && e.data === `reported ${ReportLink.reportedID}`) ReportLink.close();
  },

  // Hide the iframe while dragging so it doesn't swallow mouse events
  dragStart() {
    ReportLink.iframe.style.visibility = 'hidden';
    $.on(d, 'mouseup', ReportLink.dragEnd);
  },

  dragEnd() {
    $.off(d, 'mouseup', ReportLink.dragEnd);
    if (ReportLink.iframe) ReportLink.iframe.style.visibility = '';
  }
};
export default ReportLink;
