import 'server-only';
import sanitize from 'sanitize-html';

// THE single HTML sanitizer of the store. Used when admin rich text is saved (products, collections, pages,
// theme rich text) AND again when it is rendered on the storefront, so old rows and bypasses are covered twice.
// Customer-written text (reviews, contact) is never HTML: it is rendered as plain text by React.
const IFRAME_HOSTS = ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com', 'player.vimeo.com'];

const OPTIONS: sanitize.IOptions = {
  allowedTags: [
    'p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'blockquote', 'span', 'div', 'img', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'hr', 'small', 'sup', 'sub',
    'iframe', 'figure', 'figcaption', 'mark', 'code', 'pre',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel', 'title'],
    img: ['src', 'alt', 'width', 'height', 'title', 'loading'],
    iframe: ['src', 'width', 'height', 'allowfullscreen', 'title', 'loading'],
    td: ['colspan', 'rowspan'],
    th: ['colspan', 'rowspan'],
    '*': ['style', 'class'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowProtocolRelative: false,
  allowedIframeHostnames: IFRAME_HOSTS,
  allowIframeRelativeUrls: false,
  // Inline styles: only harmless text/box properties, never url() or expressions.
  allowedStyles: {
    '*': {
      color: [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]+$/i],
      'background-color': [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]+$/i],
      'text-align': [/^(left|right|center|justify)$/],
      'font-weight': [/^(normal|bold|bolder|lighter|\d{3})$/],
      'font-style': [/^(normal|italic)$/],
      'font-size': [/^\d+(\.\d+)?(px|em|rem|%)$/],
      'text-decoration': [/^[a-z\s-]+$/i],
      'line-height': [/^\d+(\.\d+)?(px|em|rem|%)?$/],
      width: [/^\d+(\.\d+)?(px|em|rem|%)$/, /^auto$/],
      height: [/^\d+(\.\d+)?(px|em|rem|%)$/, /^auto$/],
      'max-width': [/^\d+(\.\d+)?(px|em|rem|%)$/],
      margin: [/^[\d\s.pxemr%auto-]+$/],
      padding: [/^[\d\s.pxemr%-]+$/],
      'aspect-ratio': [/^\d+\s*\/\s*\d+$/],
      border: [/^0$/, /^none$/],
    },
  },
  transformTags: {
    a: (tagName, attribs) => {
      if (attribs.target === '_blank') attribs.rel = 'noopener noreferrer';
      return { tagName, attribs };
    },
    iframe: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: 'lazy' } }),
  },
  // drop the content of dangerous elements entirely (not just the tag)
  nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'template', 'svg', 'math', 'object', 'embed', 'title'],
  disallowedTagsMode: 'discard',
  exclusiveFilter: frame => frame.tag === 'iframe' && !frame.attribs.src,
};

export function sanitizeHtml(input: string | null | undefined): string {
  if (!input) return '';
  return sanitize(String(input), OPTIONS);
}

/** Plain text (for meta descriptions, JSON-LD, e-mails): every tag removed, entities kept encoded by React later. */
export function toPlainText(input: string | null | undefined): string {
  if (!input) return '';
  return sanitize(String(input), { allowedTags: [], allowedAttributes: {}, nonTextTags: ['script', 'style', 'textarea', 'noscript', 'template'] })
    .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
