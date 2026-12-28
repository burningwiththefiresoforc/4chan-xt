/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * DS205: Consider reworking code to avoid use of IIFEs
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
import galleryPage from './Gallery/Gallery.html';
import $ from '../platform/$';
import Callbacks from '../classes/Callbacks';
import Notice from '../classes/Notice';
import Main from '../main/Main';
import Keybinds from '../Miscellaneous/Keybinds';
import $$ from '../platform/$$';
import ImageCommon from './ImageCommon';
import Sauce from './Sauce';
import Volume from './Volume';
import Header from '../General/Header';
import { Conf, d, doc, g } from '../globals/globals';
import UI from '../General/UI';
import Get from '../General/Get';
import { debounce, dict, SECOND } from '../platform/helpers';
import Icon from '../Icons/icon';

const FITNESS_OPTIONS = ['Hide Thumbnails', 'Fit Width', 'Fit Height'];
const FULLSCREEN_EVENTS = 'fullscreenchange mozfullscreenchange webkitfullscreenchange';

let galleryNodes, galleryImages, galleryFileIDs, galleryCache;
let slideshowOn, slideDelay, slideTimeout;

function buildGallery(image) {
  let dialog, thumb;

  if (Conf['Fullscreen Gallery']) {
    $.one(d, FULLSCREEN_EVENTS, () => $.on(d, FULLSCREEN_EVENTS, closeGallery));
    doc.mozRequestFullScreen?.();
    doc.webkitRequestFullScreen?.(Element.ALLOW_KEYBOARD_INPUT);
  }

  galleryImages  = [];
  const nodes = galleryNodes = {};
  galleryFileIDs = dict();
  slideshowOn = false;

  nodes.el = dialog = $.el('div', {id: 'a-gallery'});
  $.extend(dialog, {innerHTML: galleryPage });

  const selectors = {
    buttons: '.gal-buttons',
    frame:   '.gal-image',
    name:    '.gal-name',
    count:   '.count',
    total:   '.total',
    sauce:   '.gal-sauce',
    thumbs:  '.gal-thumbnails',
    next:    '.gal-image a',
    current: '.gal-image img',
    dimensions: '.gal-dimensions'
  };
  for (const key in selectors) nodes[key] = $(selectors[key], dialog);

  const menuButton = $('.menu-button', dialog);
  nodes.menu = new UI.Menu('gallery');

  $.on(nodes.frame, 'click', onGalleryBlankClick);
  if (Conf['Mouse Wheel Volume']) $.on(nodes.frame, 'wheel', Volume.wheel);
  $.on(nodes.next,  'click', onGalleryImageAdvance);
  $.on(nodes.name,  'click', ImageCommon.download);

  const prev =  $('.gal-prev',  dialog);
  const next =  $('.gal-next',  dialog);
  const start = $('.gal-start', dialog);
  const stop =  $('.gal-stop',  dialog);
  const close = $('.gal-close', dialog);

  $.on(prev,  'click', showPrevImage);
  $.on(next,  'click', showNextImage);
  $.on(start, 'click', startSlideshow);
  $.on(stop,  'click', stopSlideshow);
  $.on(close, 'click', closeGallery);

  $.on(menuButton, 'click', function(e) {
    nodes.menu.toggle(e, this, g);
  });

  Icon.set(menuButton, 'caretDown');
  Icon.set(start, 'play');
  Icon.set(stop, 'stop');
  Icon.set(close, 'xmark');
  Icon.set(prev, 'caretLeft');
  Icon.set(next, 'caretRight');

  for (const entry of makeGallerySubEntries()) {
    entry.order = 0;
    nodes.menu.addEntry(entry);
  }

  $.on(d, 'keydown', onGalleryKeydown);
  if (Conf.Keybinds) $.off(d, 'keydown', Keybinds.keydown);

  $.on(window, 'resize', setGalleryHeight);

  for (const postThumb of $$(g.SITE.selectors.file.thumb)) {
    let post = Get.postFromNode(postThumb);
    if (!post) continue;
    for (const file of post.files) {
      if (file.thumb) {
        addGalleryThumb(post, file);
        // If no image to open is given, pick image we have scrolled to.
        if (!image && galleryFileIDs[`${post.fullID}.${file.index}`]) {
          const candidate = file.thumbLink;
          if ((Header.getTopOf(candidate) + candidate.getBoundingClientRect().height) >= 0) image = candidate;
        }
      }
    }
  }
  $.addClass(doc, 'gallery-open');

  $.add(d.body, dialog);

  nodes.thumbs.scrollTop = 0;
  nodes.current.parentElement.scrollTop = 0;

  if (image) thumb = $(`[href='${image.href}']`, nodes.thumbs);
  thumb ||= galleryImages[galleryImages.length-1];
  if (thumb) openGalleryImage(thumb);

  doc.style.overflow = 'hidden';
  nodes.total.textContent = galleryImages.length;
}

function addGalleryThumb(post, file) {
  if (post.isClone || post.isHidden ||
      !file || !file.thumb || (!file.isImage && !file.isVideo && !Conf['PDF in Gallery']) ||
      galleryFileIDs[`${post.fullID}.${file.index}`]) return;

  galleryFileIDs[`${post.fullID}.${file.index}`] = true;

  const thumb = $.el('a', {
    className: 'gal-thumb',
    href:      file.url,
    target:    '_blank',
    title:     file.name
  });

  thumb.dataset.id   = galleryImages.length;
  thumb.dataset.post = post.fullID;
  thumb.dataset.file = file.index;

  const thumbImg = file.thumb.cloneNode(false);
  thumbImg.style.cssText = '';
  $.add(thumb, thumbImg);

  $.on(thumb, 'click', onGalleryThumbClick);

  galleryImages.push(thumb);
  $.add(galleryNodes.thumbs, thumb);
}

function loadGalleryFile(thumb, errorCB) {
  const ext = thumb.href.match(/\w*$/);
  const elType = $.getOwn({'webm': 'video', 'mp4': 'video', 'ogv': 'video', 'pdf': 'iframe'}, ext) || 'img';
  const file = $.el(elType);
  $.extend(file.dataset, thumb.dataset);
  $.on(file, 'error', errorCB);
  file.src = thumb.href;
  return file;
}

function openGalleryImage(thumb) {
  let el, file, post;
  const nodes = galleryNodes;
  const oldID = +nodes.current.dataset.id;
  const newID = +thumb.dataset.id;

  // Highlight, center selected thumbnail
  if (el = galleryImages[oldID]) $.rmClass(el, 'gal-highlight');
  $.addClass(thumb, 'gal-highlight');
  nodes.thumbs.scrollTop = (thumb.offsetTop + (thumb.offsetHeight/2)) - (nodes.thumbs.clientHeight/2);

  // Load image or use preloaded image
  if (galleryCache?.dataset.id === (''+newID)) {
    file = galleryCache;
    $.off(file, 'error', onGalleryCacheError);
    $.on(file, 'error', onGalleryError);
  } else {
    file = loadGalleryFile(thumb, onGalleryError);
  }

  // Replace old image with new one
  $.off(nodes.current, 'error', onGalleryError);
  ImageCommon.pause(nodes.current);
  $.replace(nodes.current, file);
  nodes.current = file;

  if (file.nodeName === 'VIDEO') {
    file.loop = true;
    Volume.setup(file);
    if (Conf.Autoplay) file.play();
    if (Conf['Show Controls']) file.controls = true;
  }

  doc.classList.toggle('gal-pdf', file.nodeName === 'IFRAME');
  setGalleryHeight();
  nodes.count.textContent = +thumb.dataset.id + 1;
  nodes.name.download     = nodes.name.textContent = thumb.title;
  nodes.name.href         = thumb.href;
  nodes.frame.scrollTop   = 0;
  nodes.next.focus();

  if (Conf['Image Resolution'] && (post = g.posts.get(file.dataset.post)) && post.file.dimensions) {
    const [w, h] = post.file.dimensions.split('x');
    nodes.dimensions.innerText = `${w} x ${h} px`;
  }

  // Download button
  if (nodes.download) $.rm(nodes.download);
  delete nodes.download;
  if (Conf['File Info Formatting'] && (post = g.posts.get(file.dataset.post))) {
    const srcButton = $('.file-info .download-button', post.file.text);
    if (srcButton && srcButton.href === thumb.href) {
      nodes.download = srcButton.cloneNode(true);
      $.on(nodes.download, 'click', ImageCommon.download);
      $.add(nodes.buttons, nodes.download);
    }
  }

  // Set sauce links
  $.rmAll(nodes.sauce);
  if (Conf.Sauce && Sauce.links && (post = g.posts.get(file.dataset.post))) {
    const sauces = [];
    for (const link of Sauce.links) {
      let node = Sauce.createSauceLink(link, post, post.files[+file.dataset.file]);
      if (node) sauces.push($.tn(' '), node);
    }
    $.add(nodes.sauce, sauces);
  }

  // Continue slideshow if moving forward, stop otherwise
  slideshowOn && (newID > oldID || (oldID === galleryImages.length - 1 && newID === 0))
    ? setupSlideTimer() : stopSlideshow();

  // Scroll to post
  if (Conf['Scroll to Post'] && (post = g.posts.get(file.dataset.post)))
    Header.scrollTo(post.nodes.root);

  // Preload next image
  if (isNaN(oldID) || (newID === ((oldID + 1) % galleryImages.length)))
    galleryCache = loadGalleryFile(galleryImages[(newID + 1) % galleryImages.length], onGalleryCacheError);
}

function onGalleryError() {
  if (this.error?.code === MediaError.MEDIA_ERR_DECODE)
    return new Notice('error', 'Corrupt or unplayable video', 30);

  if (ImageCommon.isFromArchive(this)) return;
  const post = g.posts.get(this.dataset.post);
  const file = post.files[+this.dataset.file];
  return ImageCommon.error(this, post, file, null, url => {
    if (!url) return;
    galleryImages[+this.dataset.id].href = url;
    if (galleryNodes.current === this) return this.src = url;
  });
}

function onGalleryCacheError() { galleryCache = undefined; }

function cleanupSlideTimer() {
  clearTimeout(slideTimeout);
  const {current} = galleryNodes;
  $.off(current, 'canplaythrough load', startSlideTimer);
  $.off(current, 'ended', showNextImage);
}

function startSlideTimer() {
  slideTimeout = setTimeout(checkSlideTimer, slideDelay * SECOND);
}

function setupSlideTimer() {
  cleanupSlideTimer();
  const {current} = galleryNodes;
  const isVideo = current.nodeName === 'VIDEO';
  if (isVideo) current.play();
  (isVideo ? current.readyState >= 4 : current.complete) || current.nodeName === 'IFRAME'
    ? startSlideTimer() : $.on(current, isVideo
      ? 'canplaythrough' : 'load', startSlideTimer);
}

function checkSlideTimer() {
  const {current} = galleryNodes;
  if ((current.nodeName === 'VIDEO') && !current.paused) {
    $.on(current, 'ended', showNextImage);
    current.loop = false;
  } else {
    showNextImage();
  }
}

function onGalleryKeydown(e) {
  const key = Keybinds.keyCode(e);
  if (!key) return;
  const handlers = new Map([
    [Conf.Close, closeGallery],
    [Conf['Open Gallery'], closeGallery],
    [Conf['Next Gallery Image'], showNextImage],
    [Conf['Advance Gallery'], advanceGallery],
    [Conf['Previous Gallery Image'], showPrevImage],
    [Conf.Pause, pauseGallery],
    [Conf.Slideshow, toggleSlideshow],
    [Conf['Rotate image anticlockwise'], rotateImageLeft],
    [Conf['Rotate image clockwise'], rotateImageRight],
    [Conf['Download Gallery Image'], downloadGalleryImage]
  ]);
  const handler = handlers.get(key);
  if (!handler) return;
  e.stopPropagation();
  e.preventDefault();
  return handler();
}

function onGalleryThumbClick(e) {
  e.preventDefault();
  openGalleryImage(this);
}

function onGalleryImageClick(e) {
  e.preventDefault();
  e.stopPropagation();
  buildGallery(this);
}

function showGalleryIndex(index, fallback) {
  const thumb = galleryImages[index] || galleryImages[fallback];
  if (thumb) openGalleryImage(thumb);
}

function showPrevImage() {
  showGalleryIndex(+galleryNodes.current.dataset.id - 1, galleryImages.length - 1);
}

function showNextImage() {
  showGalleryIndex(+galleryNodes.current.dataset.id + 1, 0);
}

function onGalleryImageAdvance(e) {
  if (ImageCommon.onControls(e)) return;
  e.preventDefault();
  advanceGallery();
}

function advanceGallery() {
  return !Conf.Autoplay && galleryNodes.current.paused
    ? galleryNodes.current.play() : showNextImage();
}

function onGalleryBlankClick(e) { if (e.target === this) closeGallery(); }

const toggleSlideshow = () => (slideshowOn ? stopSlideshow : startSlideshow)();

const toggleGallery = () => galleryNodes ? closeGallery() : buildGallery();

const downloadGalleryImage = () => galleryNodes.name.click();

function pauseGallery() {
  stopSlideshow();
  const {current} = galleryNodes;
  if (current.nodeName === 'VIDEO')
    return current[current.paused ? 'play' : 'pause']();
}

function startSlideshow() {
  $.addClass(galleryNodes.buttons, 'gal-playing');
  slideshowOn = true;
  setupSlideTimer();
}

function stopSlideshow() {
  if (!slideshowOn) return;
  cleanupSlideTimer();
  const {current} = galleryNodes;
  if (current.nodeName === 'VIDEO') current.loop = true;
  $.rmClass(galleryNodes.buttons, 'gal-playing');
  slideshowOn = false;
}

const rotateImage = debounce(100, function(delta) {
  const {current} = galleryNodes;
  if (current.nodeName === 'IFRAME') return;
  current.dataRotate = ((current.dataRotate || 0) + delta) % 360;
  current.style.transform = `rotate(${current.dataRotate}deg)`;
  setGalleryHeight();
});

const rotateImageLeft = () => rotateImage(270);
const rotateImageRight = () => rotateImage(90);

function closeGallery() {
  $.off(galleryNodes.current, 'error', onGalleryError);
  ImageCommon.pause(galleryNodes.current);
  $.rm(galleryNodes.el);
  $.rmClass(doc, 'gallery-open');
  if (Conf['Fullscreen Gallery']) {
    $.off(d, FULLSCREEN_EVENTS, closeGallery);
    if (d.fullscreenElement || d.mozFullScreenElement || d.webkitFullscreenElement) {
      d.mozCancelFullScreen?.();
      d.webkitExitFullscreen?.();
    }
  }
  galleryNodes = galleryFileIDs = undefined;
  doc.style.overflow = '';

  $.off(d, 'keydown', onGalleryKeydown);
  if (Conf.Keybinds) $.on(d, 'keydown', Keybinds.keydown);
  $.off(window, 'resize', setGalleryHeight);
  clearTimeout(slideTimeout);
}

function setGalleryFitness() {
  return (this.checked ? $.addClass : $.rmClass)(doc, `gal-${this.name.toLowerCase().replace(/\s+/g, '-')}`);
}

const setGalleryHeight = debounce(100, () => {
  const {current, frame} = galleryNodes;
  const {style} = current;
  const sideways = ((current.dataRotate || 0) % 180) === 90;

  const dim = g.posts.get(current.dataset.post)?.files[+current.dataset.file].dimensions;
  if (Conf['Stretch to Fit'] && dim) {
    const [width, height] = dim.split('x');
    let containerWidth = frame.clientWidth;
    let containerHeight = doc.clientHeight - 25;

    if (sideways)
      [containerWidth, containerHeight] = [containerHeight, containerWidth];

    const minHeight = Math.min(containerHeight, (height / width) * containerWidth);
    style.minHeight = minHeight + 'px';
    style.minWidth = ((width / height) * minHeight) + 'px';
  } else {
    style.minHeight = style.minWidth = '';
  }

  if (sideways) {
    style.maxWidth  = Conf['Fit Height'] ? `${doc.clientHeight - 25}px` : 'none';
    style.maxHeight = Conf['Fit Width']  ? `${frame.clientWidth}px`     : 'none';
    const margin = (current.clientWidth - current.clientHeight)/2;
    style.margin = `${margin}px ${-margin}px`;
  } else {
    style.maxWidth = style.maxHeight = style.margin = '';
  }
});

function setSlideDelay() { slideDelay = +this.value; }

function makeGallerySubEntry(name) {
  const label = UI.checkbox(name, name);
  const input = label.firstElementChild;
  const isFitness = FITNESS_OPTIONS.includes(name);
  if (isFitness) $.on(input, 'change', setGalleryFitness);
  $.event('change', null, input);
  $.on(input, 'change', $.cb.checked);
  if (isFitness || name === 'Stretch to Fit') $.on(input, 'change', setGalleryHeight);
  return {el: label};
}

function makeGallerySubEntries() {
  const subEntries = [...FITNESS_OPTIONS, 'Stretch to Fit', 'Scroll to Post'].map(makeGallerySubEntry);

  const delayLabel = $.el('label', {innerHTML: 'Slide Delay: <input type="number" name="Slide Delay" min="0" step="any" class="field">'});
  const delayInput = delayLabel.firstElementChild;
  delayInput.value = slideDelay;
  $.on(delayInput, 'change', setSlideDelay);
  $.on(delayInput, 'change', $.cb.value);
  subEntries.push({el: delayLabel});

  return subEntries;
}

const Gallery = {
  init() {
    if (!(this.enabled = Conf.Gallery && ['index', 'thread'].includes(g.VIEW))) return;

    slideDelay = Conf['Slide Delay'];

    const el = $.el('a', {
      href: 'javascript:;',
      title: 'Gallery'
    });
    Icon.set(el, 'image', 'Gallery');

    $.on(el, 'click', toggleGallery);

    Header.addShortcut('gallery', el, 530);

    Callbacks.Post.push({
      name: 'Gallery',
      cb:   this.node
    });
  },

  node() {
    for (const file of this.files) {
      if (!file.thumb) continue;
      if (galleryNodes) {
        addGalleryThumb(this, file);
        galleryNodes.total.textContent = galleryImages.length;
      }
      if (!Conf['Image Expansion'] && (g.SITE.software !== 'tinyboard' || !Main.jsEnabled))
        $.on(file.thumbLink, 'click', onGalleryImageClick);
    }
  },

  cb: { toggle: toggleGallery },

  menu: {
    init() {
      if (!Gallery.enabled) return;

      const el = $.el('span', {
        textContent: 'Gallery',
        className: 'gallery-link'
      });

      Header.menu.addEntry({
        el,
        order: 105,
        subEntries: makeGallerySubEntries()
      });
    }
  }
};
export default Gallery;
