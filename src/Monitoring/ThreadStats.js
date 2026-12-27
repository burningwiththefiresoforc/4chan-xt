import Callbacks from "../classes/Callbacks";
import Header from "../General/Header";
import UI from "../General/UI";
import { g, Conf, E, doc, d } from "../globals/globals";
import $ from "../platform/$";
import { MINUTE, SECOND } from "../platform/helpers";

let statsThread, statsTimeout, lastPageUpdate;
let statsPostCount = 0, statsFileCount = 0, statsPostIndex = 0;
let postCountEl, fileCountEl, ipCountEl, pageCountEl;

function countThreadStats() {
  const {posts} = statsThread;
  const n = posts.keys.length;
  for (let i = statsPostIndex; i < n; i++) {
    const post = posts.get(posts.keys[i]);
    if (!post.isFetchedQuote) {
      statsPostCount++;
      statsFileCount += post.files.length;
    }
  }
  statsPostIndex = n;
}

function onStatsThreadUpdate(e) {
  fetchStatsPage();
  if (e.detail[404]) return;
  ({postCount: statsPostCount, fileCount: statsFileCount} = e.detail);
  statsPostIndex = statsThread.posts.keys.length;
  renderThreadStats();
  refetchStatsPage();
}

function onStatsPostsInserted() {
  if (statsThread.posts.keys.length <= statsPostIndex) return;
  countThreadStats();
  renderThreadStats();
  refetchStatsPage();
}

function renderThreadStats() {
  postCountEl.textContent = statsPostCount;
  fileCountEl.textContent = statsFileCount;
  if (ipCountEl) {
    if (statsThread.ipCount) {
      ipCountEl.textContent = statsThread.ipCount;
    } else if (g.BOARD?.config.user_ids) {
      const IDs = new Set();
      g.posts.forEach(post => { IDs.add(post.info.uniqueID); });
      ipCountEl.textContent = IDs.size;
    } else {
      ipCountEl.textContent = '?';
    }
  }
  postCountEl.classList.toggle('warning', statsThread.postLimit && !statsThread.isSticky);
  fileCountEl.classList.toggle('warning', statsThread.fileLimit && !statsThread.isSticky);
}

function refetchStatsPage() {
  if (pageCountEl && pageCountEl.textContent !== '1') fetchStatsPage();
}

function fetchStatsPage() {
  if (!pageCountEl) return;
  clearTimeout(statsTimeout);
  if (statsThread.isDead) {
    pageCountEl.textContent = 'Dead';
    $.addClass(pageCountEl, 'warning');
    return;
  }
  statsTimeout = setTimeout(
    fetchStatsPage,
    Conf['Purge Position'] && pageCountEl.classList.contains('warning') ? 5 * SECOND : 2 * MINUTE
  );
  $.whenModified(
    g.SITE.urls.threadsListJSON(statsThread),
    'ThreadStats',
    onStatsThreadsLoad
  );
}

function onStatsThreadsLoad() {
  if (this.status === 200) {
    let nThreads = 0;
    let i = 0;
    for (const page of this.response) nThreads += page.threads.length;
    for (let pageNum = 0; pageNum < this.response.length; pageNum++) {
      for (const thread of this.response[pageNum].threads) {
        if (thread.no === statsThread.ID) {
          pageCountEl.textContent = pageNum + 1;
          const hasWarning = i >= (nThreads - this.response[0].threads.length);
          pageCountEl.classList.toggle('warning', hasWarning);
          if (hasWarning && Conf['Purge Position']) pageCountEl.textContent += ` (${nThreads - i - 1})`;
          lastPageUpdate = new Date(thread.last_modified * SECOND);
          retryStatsPage();
          return;
        }
        i++;
      }
    }
  } else if (this.status === 304) {
    retryStatsPage();
  }
}

function retryStatsPage() {
  // If thread data is stale (modification date given < time of last post), try again.
  // Skip this on vichan sites due to sage posts not updating modification time in threads.json.
  if ((pageCountEl.textContent === '1')
    || g.SITE.threadModTimeIgnoresSage
    || (statsThread.posts.get(statsThread.lastPost).info.date <= lastPageUpdate)
  ) return;
  clearTimeout(statsTimeout);
  statsTimeout = setTimeout(fetchStatsPage, 5 * SECOND);
}

const ThreadStats = {
  init() {
    if ((g.VIEW !== 'thread') || !Conf['Thread Stats']) return;
    const showIPs = Conf['IP Count in Stats'] && g.SITE.hasIPCount;
    const showPage = Conf['Page Count in Stats'];

    const statsHTML = {innerHTML: "<span id=\"post-count\">?</span> / <span id=\"file-count\">?</span>"
      + (showIPs ? " / <span id=\"ip-count\">?</span>" : "")
      + (showPage ? " / <span id=\"page-count\">?</span>" : "")};
    let statsTitle = 'Posts / Files';
    if (showIPs) statsTitle += ' / IPs';
    if (showPage) statsTitle += Conf['Purge Position'] ? ' / Page (Purge Position)' : ' / Page';

    let sc;
    if (Conf['Updater and Stats in Header']) {
      sc = $.el('span', {
        id:    'thread-stats',
        title: statsTitle
      });
      $.extend(sc, statsHTML);
      Header.addShortcut('stats', sc, 200);
    } else {
      sc = UI.dialog('thread-stats',
        {innerHTML: "<div class=\"move\" title=\"" + E(statsTitle) + "\">" + statsHTML.innerHTML + "</div>"});
      $.addClass(doc, 'float');
      $.ready(() => $.add(d.body, sc));
    }

    postCountEl = $('#post-count', sc);
    fileCountEl = $('#file-count', sc);
    ipCountEl   = $('#ip-count',   sc);
    pageCountEl = $('#page-count', sc);

    if (pageCountEl) $.on(pageCountEl, 'click', fetchStatsPage);

    Callbacks.Thread.push({
      name: 'Thread Stats',
      cb:   this.node
    });
  },

  node() {
    statsThread = this;
    countThreadStats();
    renderThreadStats();
    fetchStatsPage();
    $.on(d, 'PostsInserted', () => $.queueTask(onStatsPostsInserted));
    $.on(d, 'ThreadUpdate', onStatsThreadUpdate);
  }
};
export default ThreadStats;
