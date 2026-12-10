// Generated from TSX by scripts/build-ui.mjs.
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/defuss-morph/dist/index.mjs
var dist_exports = {};
__export(dist_exports, {
  CAPTURE_ONLY_EVENTS: () => CAPTURE_ONLY_EVENTS,
  CLASS_ATTRIBUTE_NAME: () => CLASS_ATTRIBUTE_NAME,
  COMMENT_TYPE: () => COMMENT_TYPE,
  DANGEROUSLY_SET_INNER_HTML_ATTRIBUTE: () => DANGEROUSLY_SET_INNER_HTML_ATTRIBUTE,
  DEFAULT_TRANSITION_CONFIG: () => DEFAULT_TRANSITION_CONFIG,
  FROM_DOM_MARKER: () => FROM_DOM_MARKER,
  Fragment: () => Fragment,
  REF_ATTRIBUTE_NAME: () => REF_ATTRIBUTE_NAME,
  Reactive: () => Reactive,
  XLINK_ATTRIBUTE_NAME: () => XLINK_ATTRIBUTE_NAME,
  XMLNS_ATTRIBUTE_NAME: () => XMLNS_ATTRIBUTE_NAME,
  applyStyles: () => applyStyles,
  areDomNodesEqual: () => areDomNodesEqual,
  clearDelegatedEvents: () => clearDelegatedEvents,
  clearDelegatedEventsDeep: () => clearDelegatedEventsDeep,
  createRef: () => createRef,
  domNodeToVNode: () => domNodeToVNode,
  getMimeType: () => getMimeType,
  getRegisteredEventKeys: () => getRegisteredEventKeys,
  getRegisteredEventTypes: () => getRegisteredEventTypes,
  getRenderer: () => getRenderer,
  getTransitionStyles: () => getTransitionStyles,
  h: () => h,
  handleLifecycleEventsForOnMount: () => handleLifecycleEventsForOnMount,
  htmlStringToVNodes: () => htmlStringToVNodes,
  installReactive: () => installReactive,
  isCommentVNode: () => isCommentVNode,
  isHTML: () => isHTML,
  isMarkup: () => isMarkup,
  isRef: () => isRef,
  isSVG: () => isSVG,
  jsx: () => jsx,
  jsxDEV: () => jsxDEV,
  jsxs: () => jsxs,
  morph: () => morph,
  nsMap: () => nsMap,
  observeUnmount: () => observeUnmount,
  onClearDelegatedEvents: () => onClearDelegatedEvents,
  parseDOM: () => parseDOM,
  parseEventPropName: () => parseEventPropName,
  performTransition: () => performTransition,
  queueCallback: () => queueCallback,
  reactive: () => reactive,
  registerDelegatedEvent: () => registerDelegatedEvent,
  removeDelegatedEvent: () => removeDelegatedEvent,
  removeDelegatedEventByKey: () => removeDelegatedEventByKey,
  renderMarkup: () => renderMarkup,
  replaceDomWithVdom: () => replaceDomWithVdom,
  resolveGlobals: () => resolveGlobals,
  templateContent: () => templateContent,
  updateDomWithVdom: () => updateDomWithVdom
});
var queueCallback = (cb) => (...args) => queueMicrotask(() => cb(...args));
var CAPTURE_ONLY_EVENTS = /* @__PURE__ */ new Set([
  "focus",
  "blur",
  "scroll",
  "mouseenter",
  "mouseleave"
  // Note: focusin/focusout DO bubble, so they're not included here
]);
var elementHandlerMap = /* @__PURE__ */ new WeakMap();
var slotListeners = /* @__PURE__ */ new WeakMap();
var activeDispatches = /* @__PURE__ */ new WeakMap();
var parseEventPropName = (propName) => {
  if (!propName.startsWith("on")) return null;
  const raw = propName.slice(2);
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const isCapture = lower.endsWith("capture");
  const eventType = isCapture ? lower.slice(0, -"capture".length) : lower;
  if (!eventType) return null;
  return { eventType, capture: isCapture };
};
var getOrCreateElementHandlers = (el) => {
  const existing = elementHandlerMap.get(el);
  if (existing) return existing;
  const created = /* @__PURE__ */ new Map();
  elementHandlerMap.set(el, created);
  return created;
};
var runSlot = (target, eventType, phase, event) => {
  const handler = elementHandlerMap.get(target)?.get(eventType)?.[phase];
  if (!handler) return;
  const dispatchKey = `${eventType}:${phase}`;
  let active = activeDispatches.get(target);
  if (active?.has(dispatchKey)) return;
  if (!active) {
    active = /* @__PURE__ */ new Set();
    activeDispatches.set(target, active);
  }
  active.add(dispatchKey);
  try {
    handler.call(target, event);
  } finally {
    active.delete(dispatchKey);
  }
};
var setSlot = (target, eventType, phase, entry, handler) => {
  entry[phase] = handler;
  const key = `${eventType}:${phase}`;
  const capture = phase === "capture";
  let byKey = slotListeners.get(target);
  const installed = byKey?.get(key);
  if (handler && !installed) {
    if (!byKey) {
      byKey = /* @__PURE__ */ new Map();
      slotListeners.set(target, byKey);
    }
    const trampoline = (event) => runSlot(target, eventType, phase, event);
    byKey.set(key, trampoline);
    target.addEventListener(eventType, trampoline, capture);
  } else if (!handler && installed) {
    byKey.delete(key);
    target.removeEventListener(eventType, installed, capture);
  }
};
var clearPhase = (target, eventType, entry, phase) => {
  setSlot(target, eventType, phase, entry, void 0);
  const setKey = phase === "capture" ? "captureSet" : "bubbleSet";
  for (const handler of entry[setKey] ?? [])
    target.removeEventListener(eventType, handler, phase === "capture");
  entry[setKey] = void 0;
};
var registerDelegatedEvent = (element, eventType, handler, options = {}) => {
  const capture = options.capture || CAPTURE_ONLY_EVENTS.has(eventType);
  const phase = capture ? "capture" : "bubble";
  const byEvent = getOrCreateElementHandlers(element);
  const entry = byEvent.get(eventType) ?? {};
  byEvent.set(eventType, entry);
  if (options.multi) {
    const setKey = capture ? "captureSet" : "bubbleSet";
    const set = entry[setKey] ??= /* @__PURE__ */ new Set();
    if (!set.has(handler)) {
      set.add(handler);
      element.addEventListener(eventType, handler, capture);
    }
  } else {
    setSlot(element, eventType, phase, entry, handler);
  }
};
var isEntryEmpty = (entry) => !entry.capture && !entry.bubble && (!entry.captureSet || entry.captureSet.size === 0) && (!entry.bubbleSet || entry.bubbleSet.size === 0);
var removeDelegatedEvent = (target, eventType, handler, _options = {}) => {
  const byEvent = elementHandlerMap.get(target);
  if (!byEvent) return;
  const entry = byEvent.get(eventType);
  if (!entry) return;
  if (handler) {
    for (const phase of ["capture", "bubble"]) {
      const set = phase === "capture" ? entry.captureSet : entry.bubbleSet;
      if (set?.delete(handler))
        target.removeEventListener(eventType, handler, phase === "capture");
      if (entry[phase] === handler)
        setSlot(target, eventType, phase, entry, void 0);
    }
  } else {
    clearPhase(target, eventType, entry, "capture");
    clearPhase(target, eventType, entry, "bubble");
  }
  if (isEntryEmpty(entry)) {
    byEvent.delete(eventType);
  }
};
var clearHooks = /* @__PURE__ */ new Set();
var onClearDelegatedEvents = (hook) => {
  clearHooks.add(hook);
  return () => {
    clearHooks.delete(hook);
  };
};
var clearDelegatedEvents = (target) => {
  const byEvent = elementHandlerMap.get(target);
  if (byEvent) {
    for (const [eventType, entry] of byEvent) {
      clearPhase(target, eventType, entry, "capture");
      clearPhase(target, eventType, entry, "bubble");
    }
    byEvent.clear();
  }
  for (const hook of clearHooks) hook(target);
};
var clearDelegatedEventsDeep = (root) => {
  clearDelegatedEvents(root);
  const doc = root.ownerDocument;
  if (!doc) return;
  const walker = doc.createTreeWalker(
    root,
    1
    /* NodeFilter.SHOW_ELEMENT */
  );
  let node = walker.nextNode();
  while (node) {
    clearDelegatedEvents(node);
    node = walker.nextNode();
  }
};
var getRegisteredEventTypes = (element) => {
  const byEvent = elementHandlerMap.get(element);
  if (!byEvent) return /* @__PURE__ */ new Set();
  return new Set(byEvent.keys());
};
var getRegisteredEventKeys = (element) => {
  const byEvent = elementHandlerMap.get(element);
  if (!byEvent) return /* @__PURE__ */ new Set();
  const keys = /* @__PURE__ */ new Set();
  for (const [eventType, entry] of byEvent) {
    if (entry.bubble || entry.bubbleSet?.size) keys.add(`${eventType}:bubble`);
    if (entry.capture || entry.captureSet?.size)
      keys.add(`${eventType}:capture`);
  }
  return keys;
};
var removeDelegatedEventByKey = (element, eventType, phase) => {
  const byEvent = elementHandlerMap.get(element);
  if (!byEvent) return;
  const entry = byEvent.get(eventType);
  if (!entry) return;
  clearPhase(element, eventType, entry, phase);
  if (isEntryEmpty(entry)) byEvent.delete(eventType);
};
var FROM_DOM_MARKER = /* @__PURE__ */ Symbol("defuss-morph.from-dom");
var COMMENT_TYPE = "#comment";
var isCommentVNode = (value) => !!value && typeof value === "object" && value.type === COMMENT_TYPE;
var HTML_BOOLEAN_ATTRIBUTES = /* @__PURE__ */ new Set([
  "allowfullscreen",
  "async",
  "autofocus",
  "autoplay",
  "checked",
  "controls",
  "default",
  "defer",
  "disabled",
  "formnovalidate",
  "hidden",
  "inert",
  "ismap",
  "itemscope",
  "loop",
  "multiple",
  "muted",
  "nomodule",
  "novalidate",
  "open",
  "playsinline",
  "readonly",
  "required",
  "reversed",
  "selected"
]);
var domAttributeToVNodeValue = (attr) => HTML_BOOLEAN_ATTRIBUTES.has(attr.name.toLowerCase()) ? true : attr.value;
function parseDOM(input, type, Parser) {
  return new Parser().parseFromString(input, type);
}
function isSVG(input, Parser) {
  const doc = parseDOM(input, "image/svg+xml", Parser);
  if (!doc.documentElement) return false;
  return doc.documentElement.nodeName.toLowerCase() === "svg";
}
function isHTML(input, Parser) {
  const doc = parseDOM(input, "text/html", Parser);
  return doc.documentElement.querySelectorAll("*").length > 2;
}
var isMarkup = (input, Parser) => input.indexOf("<") > -1 && input.indexOf(">") > -1 && (isHTML(input, Parser) || isSVG(input, Parser));
function renderMarkup(markup, Parser, doc) {
  const parsed = doc ? doc : parseDOM(markup, getMimeType(markup, Parser), Parser);
  if (parsed.body) return Array.from(parsed.body.childNodes);
  return parsed.documentElement ? [parsed.documentElement] : [];
}
function getMimeType(input, Parser) {
  if (isSVG(input, Parser)) {
    return "image/svg+xml";
  }
  return "text/html";
}
var templateContent = (element) => element.localName === "template" ? element.content : void 0;
function domNodeToVNode(node) {
  if (node.nodeType === 3) {
    return node.nodeValue || "";
  }
  if (node.nodeType === 1) {
    const element = node;
    const attributes = {};
    for (let i = 0; i < element.attributes.length; i++) {
      const attr = element.attributes[i];
      attributes[attr.name] = domAttributeToVNodeValue(attr);
    }
    const children = [];
    for (let child = (templateContent(element) ?? element).firstChild; child; child = child.nextSibling) {
      children.push(domNodeToVNode(child));
    }
    attributes[FROM_DOM_MARKER] = true;
    return { type: element.localName, attributes, children };
  }
  if (node.nodeType === 8) {
    return { type: COMMENT_TYPE, value: node.nodeValue ?? "" };
  }
  return "";
}
var inertDocuments = /* @__PURE__ */ new WeakMap();
var DOCUMENT_START = /^\s*(?:<!--[\s\S]*?-->\s*)*<(?:!doctype|html|head|body)[\s>/]/i;
function htmlStringToVNodes(html, Parser) {
  if (DOCUMENT_START.test(html)) {
    return toVNodes(new Parser().parseFromString(html, "text/html").body.childNodes);
  }
  let inert = inertDocuments.get(Parser);
  if (!inert) {
    inert = new Parser().parseFromString("", "text/html");
    inertDocuments.set(Parser, inert);
  }
  const template = inert.createElement("template");
  template.innerHTML = html;
  return toVNodes(template.content.childNodes);
}
function toVNodes(nodes) {
  const vNodes = [];
  for (let i = 0; i < nodes.length; i++) {
    const vnode = domNodeToVNode(nodes[i]);
    if (vnode !== "") vNodes.push(vnode);
  }
  return vNodes;
}
var CLASS_ATTRIBUTE_NAME = "class";
var XLINK_ATTRIBUTE_NAME = "xlink";
var XMLNS_ATTRIBUTE_NAME = "xmlns";
var REF_ATTRIBUTE_NAME = "ref";
var DANGEROUSLY_SET_INNER_HTML_ATTRIBUTE = "dangerouslySetInnerHTML";
var nsMap = {
  [XMLNS_ATTRIBUTE_NAME]: "http://www.w3.org/2000/xmlns/",
  [XLINK_ATTRIBUTE_NAME]: "http://www.w3.org/1999/xlink",
  svg: "http://www.w3.org/2000/svg"
};
var observeUnmount = (domNode, onUnmount) => {
  if (!domNode || typeof onUnmount !== "function") {
    throw new Error(
      "Invalid arguments. Ensure domNode and onUnmount are valid."
    );
  }
  if (typeof MutationObserver === "undefined") {
    return;
  }
  let parentNode = domNode.parentNode;
  if (!parentNode) {
    throw new Error("The provided domNode does not have a parentNode.");
  }
  const observer = new MutationObserver((mutationsList) => {
    for (const mutation of mutationsList) {
      if (mutation.removedNodes.length > 0) {
        for (const removedNode of mutation.removedNodes) {
          if (removedNode === domNode) {
            queueMicrotask(() => {
              if (!domNode.isConnected) {
                onUnmount();
                observer.disconnect();
                return;
              }
              const newParent = domNode.parentNode;
              if (newParent && newParent !== parentNode) {
                parentNode = newParent;
                observer.disconnect();
                observer.observe(parentNode, { childList: true });
              }
            });
            return;
          }
        }
      }
    }
  });
  observer.observe(parentNode, { childList: true });
};
var unmountObserved = /* @__PURE__ */ new WeakSet();
var handleLifecycleEventsForOnMount = (newEl) => {
  if (typeof newEl?.$onMount === "function") {
    newEl.$onMount(newEl);
    newEl.$onMount = null;
  }
  if (typeof newEl?.$onUnmount === "function" && !unmountObserved.has(newEl)) {
    unmountObserved.add(newEl);
    observeUnmount(newEl, () => {
      unmountObserved.delete(newEl);
      newEl.$onUnmount?.(newEl);
    });
  }
};
var getRenderer = (document2) => {
  const renderer = {
    hasElNamespace: (domElement) => domElement.namespaceURI === nsMap.svg,
    hasSvgNamespace: (parentElement, type) => renderer.hasElNamespace(parentElement) && type !== "STYLE" && type !== "SCRIPT",
    createElementOrElements: (virtualNode, parentDomElement) => {
      if (Array.isArray(virtualNode)) {
        return renderer.createChildElements(virtualNode, parentDomElement);
      }
      if (typeof virtualNode === "string" || typeof virtualNode === "number") {
        return renderer.createTextNode(String(virtualNode), parentDomElement);
      }
      if (typeof virtualNode !== "undefined") {
        return renderer.createElement(virtualNode, parentDomElement);
      }
      return renderer.createTextNode("", parentDomElement);
    },
    createElement: (virtualNode, parentDomElement) => {
      let newEl;
      if (isCommentVNode(virtualNode)) {
        const comment = document2.createComment(virtualNode.value ?? "");
        parentDomElement?.appendChild(comment);
        return comment;
      }
      if (typeof virtualNode === "function" && virtualNode.constructor.name === "AsyncFunction") {
        newEl = document2.createElement("div");
      } else if (typeof virtualNode === "object" && virtualNode !== null && "type" in virtualNode) {
        const vNode = virtualNode;
        if (typeof vNode.type === "function") {
          newEl = document2.createElement("div");
          newEl.innerText = `FATAL ERROR: ${vNode.type._error}`;
        } else if (
          // SVG support
          typeof vNode.type === "string" && vNode.type.toUpperCase() === "SVG" || parentDomElement && renderer.hasSvgNamespace(
            parentDomElement,
            typeof vNode.type === "string" ? vNode.type.toUpperCase() : ""
          )
        ) {
          newEl = document2.createElementNS(nsMap.svg, vNode.type);
        } else {
          newEl = document2.createElement(vNode.type);
        }
        if (vNode.attributes) {
          renderer.setAttributes(vNode, newEl);
          if (vNode.attributes.dangerouslySetInnerHTML) {
            newEl.innerHTML = vNode.attributes.dangerouslySetInnerHTML.__html;
          }
        }
        if (vNode.children && !vNode.attributes?.dangerouslySetInnerHTML) {
          renderer.createChildElements(
            vNode.children,
            templateContent(newEl) ?? newEl
          );
        }
      }
      if (newEl && parentDomElement) {
        parentDomElement.appendChild(newEl);
        handleLifecycleEventsForOnMount(newEl);
      }
      return newEl;
    },
    createTextNode: (text, domElement) => {
      const node = document2.createTextNode(text.toString());
      if (domElement) {
        domElement.appendChild(node);
      }
      return node;
    },
    createChildElements: (virtualChildren, domElement) => {
      const children = [];
      for (let i = 0; i < virtualChildren.length; i++) {
        const virtualChild = virtualChildren[i];
        if (typeof virtualChild === "boolean") {
          continue;
        }
        if (virtualChild === null || typeof virtualChild !== "object" && typeof virtualChild !== "function") {
          children.push(
            renderer.createTextNode(
              (typeof virtualChild === "undefined" || virtualChild === null ? "" : virtualChild).toString(),
              domElement
            )
          );
        } else {
          children.push(
            renderer.createElement(virtualChild, domElement)
          );
        }
      }
      return children;
    },
    setAttribute: (name, value, domElement) => {
      if (typeof value === "undefined") return;
      if (name === DANGEROUSLY_SET_INNER_HTML_ATTRIBUTE) return;
      if (value === null) {
        if (name === "key") {
          delete domElement._defussKey;
          return;
        }
        if (name === REF_ATTRIBUTE_NAME || parseEventPropName(name)) return;
        const attr = name === "className" ? CLASS_ATTRIBUTE_NAME : name;
        const nsEnd = attr.match(/[A-Z]/)?.index;
        if (renderer.hasElNamespace(domElement) && nsEnd) {
          const ns = attr.substring(0, nsEnd).toLowerCase();
          const namespace = nsMap[ns];
          if (namespace && (ns === XLINK_ATTRIBUTE_NAME || ns === XMLNS_ATTRIBUTE_NAME)) {
            domElement.removeAttributeNS(namespace, attr.substring(nsEnd).toLowerCase());
            return;
          }
        }
        domElement.removeAttribute(attr);
        return;
      }
      if (name === "key") {
        domElement._defussKey = String(value);
        return;
      }
      if (name === REF_ATTRIBUTE_NAME && typeof value !== "function") {
        value.current = domElement;
        domElement._defussRef = value;
        return;
      }
      const parsed = parseEventPropName(name);
      if (parsed && typeof value === "function") {
        const { eventType, capture } = parsed;
        if (eventType === "mount") {
          domElement.$onMount = queueCallback(value);
          return;
        }
        if (eventType === "unmount") {
          domElement.$onUnmount = queueCallback(value);
          return;
        }
        registerDelegatedEvent(
          domElement,
          eventType,
          value,
          { capture }
        );
        return;
      }
      if (name === "className") {
        name = CLASS_ATTRIBUTE_NAME;
      }
      if (name === CLASS_ATTRIBUTE_NAME && Array.isArray(value)) {
        value = value.filter((val) => !!val).join(" ");
      }
      const nsEndIndex = name.match(/[A-Z]/)?.index;
      if (renderer.hasElNamespace(domElement) && nsEndIndex) {
        const ns = name.substring(0, nsEndIndex).toLowerCase();
        const attrName = name.substring(nsEndIndex, name.length).toLowerCase();
        const namespace = nsMap[ns] || null;
        domElement.setAttributeNS(
          namespace,
          ns === XLINK_ATTRIBUTE_NAME || ns === XMLNS_ATTRIBUTE_NAME ? `${ns}:${attrName}` : name,
          String(value)
        );
      } else if (name === "style" && typeof value !== "string") {
        const styleObj = value;
        for (const prop of Object.keys(styleObj)) {
          domElement.style[prop] = String(
            styleObj[prop]
          );
        }
      } else if (typeof value === "boolean") {
        domElement[name] = value;
        if (value) {
          domElement.setAttribute(name, "");
        } else {
          domElement.removeAttribute(name);
        }
      } else if (
        // Controlled input props: use property assignment for live value,
        // AND setAttribute so SSG serialization (w3c-xmlserializer) includes it
        (name === "value" || name === "checked" || name === "selectedIndex") && (domElement.nodeName === "INPUT" || domElement.nodeName === "TEXTAREA" || domElement.nodeName === "SELECT")
      ) {
        domElement[name] = value;
        if (name === "checked") {
          if (value) {
            domElement.setAttribute("checked", "");
          } else {
            domElement.removeAttribute("checked");
          }
        } else if (name === "value") {
          domElement.setAttribute("value", String(value));
        }
      } else {
        domElement.setAttribute(name, String(value));
      }
    },
    setAttributes: (virtualNode, domElement) => {
      const attrNames = Object.keys(virtualNode.attributes ?? {});
      for (let i = 0; i < attrNames.length; i++) {
        renderer.setAttribute(
          attrNames[i],
          virtualNode.attributes[attrNames[i]],
          domElement
        );
      }
    }
  };
  return renderer;
};
var longestIncreasingRun = (values) => {
  const n = values.length;
  const marked = new Uint8Array(n);
  const tails = new Int32Array(n);
  const previous = new Int32Array(n);
  let length = 0;
  for (let i = 0; i < n; i++) {
    const value = values[i];
    if (value < 0) continue;
    let low = 0;
    let high = length;
    while (low < high) {
      const mid = low + high >> 1;
      if (values[tails[mid]] < value) low = mid + 1;
      else high = mid;
    }
    previous[i] = low > 0 ? tails[low - 1] : -1;
    tails[low] = i;
    if (low === length) length++;
  }
  for (let i = length > 0 ? tails[length - 1] : -1; i >= 0; i = previous[i]) marked[i] = 1;
  return marked;
};
var areDomNodesEqual = (oldNode, newNode) => {
  if (oldNode === newNode) return true;
  if (oldNode.nodeType !== newNode.nodeType) return false;
  if (oldNode.nodeType === 1) {
    const oldElement = oldNode;
    const newElement = newNode;
    if (oldElement.tagName !== newElement.tagName) return false;
    const oldAttrs = oldElement.attributes;
    const newAttrs = newElement.attributes;
    if (oldAttrs.length !== newAttrs.length) return false;
    for (let i = 0; i < oldAttrs.length; i++) {
      const oldAttr = oldAttrs[i];
      const newAttrValue = newElement.getAttribute(oldAttr.name);
      if (oldAttr.value !== newAttrValue) return false;
    }
  }
  if (oldNode.nodeType === 3 || oldNode.nodeType === 8) {
    if (oldNode.nodeValue !== newNode.nodeValue) return false;
  }
  return true;
};
function isTextLike(value) {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}
function isVNode$1(value) {
  return Boolean(
    value && typeof value === "object" && "type" in value
  );
}
function toValidChild(child, lenient = false) {
  if (child == null) return child;
  if (isTextLike(child)) return child;
  if (isVNode$1(child)) return child;
  if (lenient && child && typeof child === "object" && "attributes" in child)
    return child;
  return void 0;
}
function normalizeChildren(input, lenient = false) {
  const raw = [];
  const pushChild = (child) => {
    if (Array.isArray(child)) {
      child.forEach(pushChild);
      return;
    }
    const valid = toValidChild(child, lenient);
    if (typeof valid === "undefined") return;
    if (isVNode$1(valid) && (valid.type === "fragment" || valid.type === "Fragment")) {
      const nested = Array.isArray(valid.children) ? valid.children : [];
      nested.forEach(pushChild);
      return;
    }
    if (valid === null || typeof valid === "undefined" || typeof valid === "boolean")
      return;
    raw.push(valid);
  };
  pushChild(input);
  const fused = [];
  let buffer = null;
  const flush = () => {
    if (buffer !== null && buffer.length > 0) fused.push(buffer);
    buffer = null;
  };
  for (const child of raw) {
    if (typeof child === "string" || typeof child === "number" || typeof child === "boolean") {
      buffer = (buffer ?? "") + String(child);
      continue;
    }
    flush();
    fused.push(child);
  }
  flush();
  return fused;
}
function getVNodeMatchKey(child) {
  if (!child || typeof child !== "object") return null;
  const key = child.attributes?.key;
  if (typeof key === "string" || typeof key === "number")
    return `k:${String(key)}`;
  const id = child.attributes?.id;
  if (typeof id === "string" && id.length > 0) return `id:${id}`;
  return null;
}
function describePatchItem(child) {
  if (child && typeof child === "object") {
    return `<${typeof child.type === "string" ? child.type : "component"}>`;
  }
  return "plain text";
}
function getDomMatchKeys(node) {
  if (node.nodeType !== 1) return [];
  const el = node;
  const keys = [];
  const internalKey = el._defussKey;
  if (internalKey) keys.push(`k:${internalKey}`);
  const attrKey = el.getAttribute("key");
  if (attrKey) keys.push(`k:${attrKey}`);
  const id = el.id;
  if (id) keys.push(`id:${id}`);
  return keys;
}
function areNodeAndChildMatching(domNode, child) {
  if (typeof child === "string" || typeof child === "number" || typeof child === "boolean") {
    return domNode.nodeType === 3;
  }
  if (isCommentVNode(child)) return domNode.nodeType === 8;
  if (child && typeof child === "object") {
    if (domNode.nodeType !== 1) return false;
    const el = domNode;
    const oldTag = el.tagName.toLowerCase();
    const newTag = typeof child.type === "string" ? child.type.toLowerCase() : "";
    if (!newTag || oldTag !== newTag) return false;
    return true;
  }
  return false;
}
function createDomFromChild(child, globals) {
  const renderer = getRenderer(globals.window.document);
  if (child == null) return void 0;
  if (typeof child === "string" || typeof child === "number" || typeof child === "boolean") {
    return [globals.window.document.createTextNode(String(child))];
  }
  const created = renderer.createElementOrElements(child);
  if (!created) return void 0;
  const nodes = Array.isArray(created) ? created : [created];
  return nodes.filter(Boolean);
}
var declares = (attributes, name) => Object.hasOwn(attributes, name) && attributes[name] !== void 0;
function shouldPreserveFormStateAttribute(el, attrName, vnode) {
  const tag = el.tagName.toLowerCase();
  const hasExplicit = declares(vnode.attributes ?? {}, attrName);
  if (hasExplicit) return false;
  if (tag === "input") return attrName === "value" || attrName === "checked";
  if (tag === "textarea") return attrName === "value";
  if (tag === "select") return attrName === "value";
  return false;
}
function patchElementInPlace(el, vnode, globals, mergeAttributes = false) {
  const renderer = getRenderer(globals.window.document);
  const existingAttrs = mergeAttributes ? [] : Array.from(el.attributes);
  const nextAttrs = vnode.attributes ?? {};
  for (const attr of existingAttrs) {
    const { name } = attr;
    if (name === "key") continue;
    if (name.startsWith("on")) continue;
    if (name === "class" && (declares(nextAttrs, "class") || declares(nextAttrs, "className"))) {
      continue;
    }
    if (!declares(nextAttrs, name)) {
      if (shouldPreserveFormStateAttribute(el, name, vnode)) continue;
      el.removeAttribute(name);
    }
  }
  const preserveDelegatedHandlers = mergeAttributes || Boolean(nextAttrs[FROM_DOM_MARKER]);
  if (!preserveDelegatedHandlers) {
    const registeredKeys = getRegisteredEventKeys(el);
    const nextEventKeys = /* @__PURE__ */ new Set();
    for (const propName of Object.keys(nextAttrs)) {
      const parsed = parseEventPropName(propName);
      if (parsed && typeof nextAttrs[propName] === "function") {
        const phase = parsed.capture ? "capture" : "bubble";
        nextEventKeys.add(`${parsed.eventType}:${phase}`);
      }
    }
    for (const key of registeredKeys) {
      if (!nextEventKeys.has(key)) {
        const [eventType, phase] = key.split(":");
        removeDelegatedEventByKey(
          el,
          eventType,
          phase
        );
      }
    }
  }
  renderer.setAttributes(vnode, el);
  handleLifecycleEventsForOnMount(el);
  const d = vnode.attributes?.dangerouslySetInnerHTML;
  if (d && typeof d === "object" && typeof d.__html === "string") {
    el.innerHTML = d.__html;
    return;
  }
  const tag = el.tagName.toLowerCase();
  if (tag === "textarea") {
    const isControlled = Object.hasOwn(nextAttrs, "value");
    const isActive = el.ownerDocument?.activeElement === el;
    if (isActive && !isControlled) return;
  }
  if (mergeAttributes && (vnode.children === void 0 || vnode.children.length === 0 && nextAttrs[FROM_DOM_MARKER]))
    return;
  morphDomDirect(el, vnode.children ?? [], globals);
}
function replaceNode(old, next2) {
  if (old.nodeType === 1)
    clearDelegatedEventsDeep(old);
  old.parentNode?.replaceChild(next2, old);
}
function morphNode(domNode, child, globals, mergeAttributes = false) {
  if (typeof child === "string" || typeof child === "number" || typeof child === "boolean") {
    const text = String(child);
    if (domNode.nodeType === 3) {
      if (domNode.nodeValue !== text) domNode.nodeValue = text;
      return domNode;
    }
    const next2 = globals.window.document.createTextNode(text);
    replaceNode(domNode, next2);
    return next2;
  }
  if (isCommentVNode(child)) {
    const data = child.value ?? "";
    if (domNode.nodeType === 8) {
      if (domNode.nodeValue !== data) domNode.nodeValue = data;
      return domNode;
    }
    const next2 = globals.window.document.createComment(data);
    replaceNode(domNode, next2);
    return next2;
  }
  if (child && typeof child === "object") {
    const newType = typeof child.type === "string" ? child.type : null;
    if (!newType) return domNode;
    if (domNode.nodeType !== 1) {
      const created = createDomFromChild(child, globals);
      const first = Array.isArray(created) ? created[0] : created;
      if (!first) return null;
      domNode.parentNode?.replaceChild(first, domNode);
      handleLifecycleEventsForOnMount(first);
      return first;
    }
    const el = domNode;
    const oldTag = el.tagName.toLowerCase();
    const newTag = newType.toLowerCase();
    if (oldTag !== newTag) {
      const created = createDomFromChild(child, globals);
      const first = Array.isArray(created) ? created[0] : created;
      if (!first) return null;
      replaceNode(el, first);
      handleLifecycleEventsForOnMount(first);
      return first;
    }
    patchElementInPlace(el, child, globals, mergeAttributes);
    return el;
  }
  if (domNode.nodeType === 1)
    clearDelegatedEventsDeep(domNode);
  domNode.parentNode?.removeChild(domNode);
  return null;
}
var renderingNodes = /* @__PURE__ */ new WeakSet();
var pendingMorphs = /* @__PURE__ */ new Map();
var resolveGlobals = (el, globals) => {
  if (globals) return globals;
  const win = el?.ownerDocument?.defaultView ?? globalThis;
  return { window: win };
};
function isAncestorRendering(el) {
  let current = el.parentElement;
  while (current) {
    if (renderingNodes.has(current)) return true;
    current = current.parentElement;
  }
  return false;
}
function flushPendingMorphs() {
  if (pendingMorphs.size === 0) return;
  const snapshot = [...pendingMorphs.entries()];
  pendingMorphs.clear();
  for (const [el, { vdom, globals, mode }] of snapshot) {
    if (!el.isConnected) continue;
    updateDomWithVdom(el, vdom, globals, mode);
  }
}
function updateDomWithVdom(parentElement, newVDOM, globals, mode = "replace") {
  const resolvedGlobals = resolveGlobals(parentElement, globals);
  if (renderingNodes.has(parentElement) || isAncestorRendering(parentElement)) {
    pendingMorphs.set(parentElement, {
      vdom: newVDOM,
      globals: resolvedGlobals,
      mode
    });
    return;
  }
  renderingNodes.add(parentElement);
  try {
    morphDomDirect(parentElement, newVDOM, resolvedGlobals, mode);
  } finally {
    renderingNodes.delete(parentElement);
  }
  flushPendingMorphs();
}
function morphDiff(targetRoot, patchItems, globals) {
  const keyedPool = /* @__PURE__ */ new Map();
  for (const node of Array.from(targetRoot.childNodes)) {
    for (const k of getDomMatchKeys(node)) {
      if (!keyedPool.has(k)) keyedPool.set(k, node);
    }
  }
  for (const item of patchItems) {
    if (typeof item === "string" && item.trim() === "") continue;
    if (isCommentVNode(item)) continue;
    const key = getVNodeMatchKey(item);
    if (!key) {
      throw new Error(
        `morph diff: patch items must be elements with a key or id attribute (got ${describePatchItem(item)})`
      );
    }
    const match = keyedPool.get(key);
    if (match) {
      const patchItem = item && typeof item === "object" && !item.type ? { ...item, type: match.tagName.toLowerCase() } : item;
      morphNode(match, patchItem, globals, true);
      continue;
    }
    if (!item?.type) {
      throw new Error(
        `morph diff: new (unmatched) patch items must declare a tag (type), got key/id "${key}"`
      );
    }
    const created = createDomFromChild(item, globals) ?? [];
    for (const node of created) {
      targetRoot.appendChild(node);
      handleLifecycleEventsForOnMount(node);
    }
  }
}
function moveNode(parent, node, anchor) {
  if (typeof parent.moveBefore === "function") {
    try {
      parent.moveBefore(node, anchor);
      return;
    } catch {
    }
  }
  const doc = node.ownerDocument;
  const active = doc?.activeElement;
  const holdsFocus = !!active && active !== doc.body && node.contains(active);
  let selection;
  if (holdsFocus) {
    try {
      if (active.selectionStart !== null && active.selectionStart !== void 0) {
        selection = [active.selectionStart, active.selectionEnd ?? active.selectionStart, active.selectionDirection ?? "none"];
      }
    } catch {
      selection = void 0;
    }
  }
  parent.insertBefore(node, anchor);
  if (holdsFocus && active.isConnected && doc.activeElement !== active) {
    active.focus({ preventScroll: true });
    if (selection) active.setSelectionRange(...selection);
  }
}
function patchByPosition(targetRoot, nextChildren, globals) {
  const live2 = targetRoot.childNodes;
  if (live2.length !== nextChildren.length) return false;
  for (let c = 0; c < nextChildren.length; c++) {
    const node = live2[c];
    const child = nextChildren[c];
    if (getVNodeMatchKey(child) !== null || !areNodeAndChildMatching(node, child)) return false;
    if (node.nodeType === 1 && getDomMatchKeys(node).length > 0) return false;
  }
  for (let c = 0; c < nextChildren.length; c++) morphNode(live2[c], nextChildren[c], globals);
  return true;
}
function morphDomDirect(parentElement, newVDOM, globals, mode = "replace") {
  const el = parentElement;
  const isCustomElement = el.tagName.includes("-");
  const targetRoot = templateContent(parentElement) ?? (el.shadowRoot && !isCustomElement ? el.shadowRoot : parentElement);
  const nextChildren = normalizeChildren(newVDOM, mode === "diff");
  if (mode === "diff") {
    morphDiff(targetRoot, nextChildren, globals);
    return;
  }
  if (patchByPosition(targetRoot, nextChildren, globals)) return;
  const existing = Array.from(targetRoot.childNodes);
  const keyedPool = /* @__PURE__ */ new Map();
  const nodeKeys = [];
  const unkeyedPool = [];
  for (let i = 0; i < existing.length; i++) {
    const keys = getDomMatchKeys(existing[i]);
    if (keys.length > 0) {
      nodeKeys[i] = keys;
      let addedToKeyedPool = false;
      for (const k of keys) {
        if (!keyedPool.has(k)) {
          keyedPool.set(k, i);
          addedToKeyedPool = true;
        }
      }
      if (!addedToKeyedPool) {
        unkeyedPool.push(i);
      }
    } else {
      unkeyedPool.push(i);
    }
  }
  const consumeKeyedNode = (i) => {
    for (const k of nodeKeys[i] ?? []) {
      if (keyedPool.get(k) === i) keyedPool.delete(k);
    }
  };
  const takeUnkeyedMatch = (child) => {
    for (let j = 0; j < unkeyedPool.length; j++) {
      const i = unkeyedPool[j];
      if (areNodeAndChildMatching(existing[i], child)) {
        unkeyedPool.splice(j, 1);
        return i;
      }
    }
    return -1;
  };
  const count = nextChildren.length;
  const matched = new Int32Array(count);
  let inOrder = true;
  let previous = -1;
  for (let c = 0; c < count; c++) {
    const child = nextChildren[c];
    const key = getVNodeMatchKey(child);
    let i = -1;
    if (key) {
      const hit = keyedPool.get(key);
      if (hit !== void 0) {
        i = hit;
        consumeKeyedNode(hit);
      }
    } else {
      i = takeUnkeyedMatch(child);
    }
    matched[c] = i;
    if (i >= 0) {
      if (i < previous) inOrder = false;
      previous = i;
    }
  }
  const stays = inOrder ? null : longestIncreasingRun(matched);
  const staying = (c) => matched[c] >= 0 && (stays === null || stays[c] === 1);
  let anchorAt = 0;
  while (anchorAt < count && !staying(anchorAt)) anchorAt++;
  for (let c = 0; c < count; c++) {
    if (anchorAt <= c) {
      anchorAt = c + 1;
      while (anchorAt < count && !staying(anchorAt)) anchorAt++;
    }
    const anchor = anchorAt < count ? existing[matched[anchorAt]] : null;
    const child = nextChildren[c];
    if (matched[c] >= 0) {
      const match = existing[matched[c]];
      if (!staying(c)) moveNode(targetRoot, match, anchor);
      morphNode(match, child, globals);
      continue;
    }
    const created = createDomFromChild(child, globals);
    if (!created || Array.isArray(created) && created.length === 0) continue;
    const nodes = Array.isArray(created) ? created : [created];
    for (const node of nodes) {
      targetRoot.insertBefore(node, anchor);
      handleLifecycleEventsForOnMount(node);
    }
  }
  const remaining = /* @__PURE__ */ new Set();
  for (const i of unkeyedPool) remaining.add(existing[i]);
  for (const i of keyedPool.values()) remaining.add(existing[i]);
  for (const node of remaining) {
    if (node.parentNode === targetRoot) {
      if (node.nodeType === 1) {
        clearDelegatedEventsDeep(node);
      }
      targetRoot.removeChild(node);
    }
  }
}
function replaceDomWithVdom(parentElement, newVDOM, globals) {
  const resolvedGlobals = resolveGlobals(parentElement, globals);
  while (parentElement.firstChild) {
    const child = parentElement.firstChild;
    if (child.nodeType === 1)
      clearDelegatedEventsDeep(child);
    parentElement.removeChild(child);
  }
  const renderer = getRenderer(resolvedGlobals.window.document);
  const newDom = renderer.createElementOrElements(
    newVDOM
  );
  if (Array.isArray(newDom)) {
    for (const node of newDom) {
      if (node) {
        parentElement.appendChild(node);
        handleLifecycleEventsForOnMount(node);
      }
    }
  } else if (newDom) {
    parentElement.appendChild(newDom);
    handleLifecycleEventsForOnMount(newDom);
  }
}
var injectShakeKeyframes = (doc) => {
  if (!doc) return;
  if (!doc.getElementById("defuss-shake")) {
    const style = doc.createElement("style");
    style.id = "defuss-shake";
    style.textContent = "@keyframes shake{0%,100%{transform:translate3d(0,0,0)}10%,30%,50%,70%,90%{transform:translate3d(-10px,0,0)}20%,40%,60%,80%{transform:translate3d(10px,0,0)}}";
    doc.head.appendChild(style);
  }
};
var getTransitionStyles = (type, duration, easing = "ease-in-out") => {
  const t = `transform ${duration}ms ${easing}, opacity ${duration}ms ${easing}`;
  const styles = {
    fade: {
      enter: { opacity: "0", transition: t, transform: "translate3d(0,0,0)" },
      enterActive: { opacity: "1" },
      exit: { opacity: "1", transition: t, transform: "translate3d(0,0,0)" },
      exitActive: { opacity: "0" }
    },
    "slide-left": {
      enter: {
        transform: "translate3d(100%,0,0)",
        opacity: "0.5",
        transition: t
      },
      enterActive: { transform: "translate3d(0,0,0)", opacity: "1" },
      exit: { transform: "translate3d(0,0,0)", opacity: "1", transition: t },
      exitActive: { transform: "translate3d(-100%,0,0)", opacity: "0.5" }
    },
    "slide-right": {
      enter: {
        transform: "translate3d(-100%,0,0)",
        opacity: "0.5",
        transition: t
      },
      enterActive: { transform: "translate3d(0,0,0)", opacity: "1" },
      exit: { transform: "translate3d(0,0,0)", opacity: "1", transition: t },
      exitActive: { transform: "translate3d(100%,0,0)", opacity: "0.5" }
    },
    shake: (() => {
      injectShakeKeyframes(
        typeof document !== "undefined" ? document : void 0
      );
      return {
        enter: {
          transform: "translate3d(0,0,0)",
          opacity: "1",
          transition: "none"
        },
        enterActive: {
          transform: "translate3d(0,0,0)",
          opacity: "1",
          animation: `shake ${duration}ms cubic-bezier(0.36,0.07,0.19,0.97)`
        },
        exit: {
          transform: "translate3d(0,0,0)",
          opacity: "1",
          transition: "none"
        },
        exitActive: {
          transform: "translate3d(0,0,0)",
          opacity: "1",
          animation: `shake ${duration}ms cubic-bezier(0.36,0.07,0.19,0.97)`
        }
      };
    })()
  };
  return styles[type] || { enter: {}, enterActive: {}, exit: {}, exitActive: {} };
};
var applyStyles = (el, styles) => Object.entries(styles).forEach(
  ([k, v]) => el.style.setProperty(k, String(v))
);
var DEFAULT_TRANSITION_CONFIG = {
  type: "fade",
  duration: 300,
  easing: "ease-in-out",
  delay: 0,
  target: "parent"
};
var wait = (ms) => new Promise((r) => setTimeout(r, ms));
var performCrossfade = async (element, updateCallback, duration, easing) => {
  const originalStyle = element.style.cssText;
  const snapshot = element.cloneNode(true);
  const doc = element.ownerDocument;
  try {
    const rect = element.getBoundingClientRect();
    const top = rect.top + (doc.defaultView?.scrollY ?? 0);
    const left = rect.left + (doc.defaultView?.scrollX ?? 0);
    snapshot.style.cssText = `position:absolute;top:${top}px;left:${left}px;width:${rect.width}px;height:${rect.height}px;opacity:1;transition:opacity ${duration}ms ${easing};z-index:1000;`;
    element.style.opacity = "0";
    element.style.transition = `opacity ${duration}ms ${easing}`;
    doc.body.appendChild(snapshot);
    await updateCallback();
    void element.offsetHeight;
    snapshot.style.opacity = "0";
    element.style.opacity = "1";
    await wait(duration);
    doc.body.removeChild(snapshot);
  } catch (error) {
    if (snapshot.parentElement) doc.body.removeChild(snapshot);
    throw error;
  } finally {
    element.style.cssText = originalStyle;
  }
};
var performTransition = async (element, updateCallback, config = {}) => {
  const {
    type = "fade",
    duration = 300,
    easing = "ease-in-out",
    delay = 0
  } = { ...DEFAULT_TRANSITION_CONFIG, ...config };
  if (type === "none") {
    await updateCallback();
    return;
  }
  if (delay > 0) await wait(delay);
  if (type === "fade") {
    await performCrossfade(element, updateCallback, duration, easing);
    return;
  }
  const styles = config.styles || getTransitionStyles(type, duration, easing);
  const originalTransition = element.style.transition;
  const originalAnimation = element.style.animation;
  try {
    if (type === "shake") {
      element.style.animation = "none";
      void element.offsetHeight;
    }
    applyStyles(element, styles.exit);
    void element.offsetHeight;
    applyStyles(element, styles.exitActive);
    await wait(duration);
    await updateCallback();
    applyStyles(element, styles.enter);
    void element.offsetHeight;
    applyStyles(element, styles.enterActive);
    await wait(duration);
    element.style.transition = originalTransition;
    element.style.animation = originalAnimation;
  } catch (error) {
    element.style.transition = originalTransition;
    element.style.animation = originalAnimation;
    throw error;
  }
};
var inflightTransitions = /* @__PURE__ */ new WeakMap();
var morph = (el, newContent, options = {}) => {
  const globals = resolveGlobals(el);
  const win = globals.window;
  const mode = options.diff ? "diff" : "replace";
  const apply = (content) => updateDomWithVdom(
    el,
    typeof content === "string" ? htmlStringToVNodes(content, win.DOMParser) : content,
    globals,
    mode
  );
  const transition = options.transition;
  if (transition && transition.type !== "none") {
    const config = { ...DEFAULT_TRANSITION_CONFIG, ...transition };
    const transitionTarget = config.target === "self" ? el : el.parentElement;
    if (!transitionTarget) {
      apply(newContent);
      return Promise.resolve();
    }
    const slot2 = { content: newContent };
    inflightTransitions.set(el, slot2);
    return performTransition(
      transitionTarget,
      // apply the latest requested content — but only if this transition
      // still owns the slot; when a newer transition has taken it over (or
      // already completed and cleaned it up), this deferred update is stale
      // and must not clobber the newer content
      async () => {
        if (inflightTransitions.get(el) === slot2) apply(slot2.content);
      },
      config
    ).finally(() => {
      if (inflightTransitions.get(el) === slot2) inflightTransitions.delete(el);
    });
  }
  const slot = inflightTransitions.get(el);
  if (slot) slot.content = newContent;
  apply(newContent);
};
var toChildren$1 = (children) => children === void 0 ? [] : Array.isArray(children) ? children.flat(Infinity) : [children];
var isVNode = (value) => typeof value === "object" && value !== null && !Array.isArray(value) && "type" in value;
var Fragment = (props) => toChildren$1(props?.children);
function jsx(type, props, key) {
  const { children, ...attributes } = props ?? {};
  const resolvedKey = key ?? attributes.key;
  if (resolvedKey !== void 0) attributes.key = resolvedKey;
  if (typeof type === "function") {
    const result = type(children === void 0 ? attributes : { ...attributes, children });
    return resolvedKey !== void 0 && isVNode(result) && result.attributes?.key === void 0 ? { ...result, attributes: { ...result.attributes, key: resolvedKey } } : result;
  }
  return { type, attributes, children: toChildren$1(children) };
}
var jsxs = jsx;
var jsxDEV = (type, props, key) => jsx(type, props, key);
function h(type, props, ...children) {
  return jsx(type, children.length === 0 ? props : { ...props, children: children.length === 1 ? children[0] : children });
}
var createRef = (state) => ({
  current: null,
  state
});
var isRef = (value) => typeof value === "object" && value !== null && "current" in value;
var isElement = (value) => typeof value === "object" && value !== null && value.nodeType === 1;
var toStores = (store, caller) => {
  const stores = Array.isArray(store) ? store : [store];
  stores.forEach((candidate, index) => {
    if (typeof candidate?.subscribe !== "function") {
      throw new TypeError(`${caller}: store${Array.isArray(store) ? ` ${index}` : ""} has no subscribe() method`);
    }
  });
  return stores;
};
var listen = (stores, update) => {
  const unsubscribes = stores.map((store) => {
    const result = store.subscribe(() => update());
    if (typeof result === "function") return result;
    return () => result?.unsubscribe?.();
  });
  return () => {
    for (const unsubscribe of unsubscribes) unsubscribe();
  };
};
var resolveTarget = (target) => {
  if (isElement(target)) return () => [target];
  if (isRef(target)) {
    if (!isElement(target.current)) {
      throw new TypeError(
        "reactive: the ref has no element yet; call reactive() after the element is rendered (in onMount or later)"
      );
    }
    return () => isElement(target.current) ? [target.current] : [];
  }
  if (target && typeof target.length === "number") {
    const elements2 = Array.from(target).filter(isElement);
    return () => elements2;
  }
  throw new TypeError("reactive: the target must be an element, a ref or a list of elements");
};
function reactive(config, target) {
  const stores = toStores(config?.store, "reactive");
  if (typeof config.render !== "function") throw new TypeError("reactive: config.render must be a function");
  const elements2 = resolveTarget(target);
  if (config.signal?.aborted || elements2().length === 0) return () => {
  };
  const update = () => {
    for (const el of elements2()) morph(el, config.render());
  };
  update();
  const unsubscribe = listen(stores, update);
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    unsubscribe();
    config.signal?.removeEventListener("abort", dispose);
    config.cleanup?.();
  };
  config.signal?.addEventListener("abort", dispose, { once: true });
  return dispose;
}
var mounted = /* @__PURE__ */ new WeakMap();
var toChildren = (content) => {
  if (typeof content === "string") {
    if (!/[<&]/.test(content)) return content === "" ? [] : [content];
    const Parser = globalThis.DOMParser;
    if (!Parser) {
      throw new TypeError("Reactive: rendering an HTML string needs a global DOMParser; return JSX/VNodes, or call reactive()");
    }
    return htmlStringToVNodes(content, Parser);
  }
  return Array.isArray(content) ? content.flat(Infinity) : [content];
};
function Reactive(props) {
  const { store, render, cleanup, tag = "div", onMount, onUnmount, children: _children, ...attributes } = props;
  const stores = toStores(store, "Reactive");
  if (typeof render !== "function") throw new TypeError("Reactive: the render prop must be a function");
  return {
    type: tag,
    attributes: {
      ...attributes,
      // morph runs onMount in a microtask after inserting the wrapper, and again after every patch of it by a
      // parent re-render: the subscription moves to this render's stores and render function, and one render here
      // picks up a store change made between the render that built the wrapper and this callback. VERIFIED:
      // reactive.test.ts ("picks up a store change made before its mount callback ran", "keeps one subscription")
      onMount: (el) => {
        mounted.get(el)?.unsubscribe();
        mounted.set(el, { unsubscribe: listen(stores, () => morph(el, render())), cleanup });
        morph(el, render());
        if (typeof onMount === "function") onMount(el);
      },
      onUnmount: (el) => {
        const entry = mounted.get(el);
        mounted.delete(el);
        entry?.unsubscribe();
        entry?.cleanup?.();
        if (typeof onUnmount === "function") onUnmount(el);
      }
    },
    children: toChildren(render())
  };
}
var installReactive = (df$2) => {
  const fn = df$2?.fn;
  if (typeof fn !== "object" || fn === null) {
    throw new TypeError("installReactive: expected defuss-query's df$ (a df$ with a df$.fn prototype)");
  }
  Object.defineProperty(fn, "reactive", {
    configurable: true,
    writable: true,
    value: function(config) {
      reactive(config, this);
      return this;
    }
  });
  return df$2;
};

// node_modules/defuss-query/dist/dom.js
var isNode = (value) => !!value && typeof value === "object" && typeof value.nodeType === "number";
var isElement2 = (value) => isNode(value) && value.nodeType === 1;
var isTarget = (value) => !!value && typeof value.addEventListener === "function";
var documentOf = (value) => {
  const doc = value?.document ?? (isNode(value) ? value.nodeType === 9 ? value : value.ownerDocument : void 0) ?? globalThis.document;
  if (!doc)
    throw new Error("defuss-query: a DOM document or explicit context is required");
  return doc;
};
var elements = (items) => Array.from(items).filter(isElement2);
var tokens = (input) => (typeof input === "string" ? input : input.join(" ")).split(/\s+/).filter(Boolean);
var rootOf = (el) => !el.localName.includes("-") && el.shadowRoot ? el.shadowRoot : el;
function createDomAdapter(api) {
  const requireMorph = () => {
    if (typeof api.morph !== "function" || typeof api.getRenderer !== "function")
      throw new Error("defuss-query: load defuss-morph before creating or mutating DOM");
  };
  function parse(html, context2) {
    requireMorph();
    const doc = documentOf(context2);
    const Parser = doc.defaultView?.DOMParser;
    if (!Parser)
      throw new Error("defuss-query: context document has no DOMParser");
    const tag = /^\s*(?:<!--[\s\S]*?-->\s*)*<([a-z][\w:-]*)/i.exec(html)?.[1].toLowerCase();
    const wrappers = {
      tr: ["table", "tbody"],
      td: ["table", "tbody", "tr"],
      th: ["table", "tbody", "tr"],
      tbody: ["table"],
      thead: ["table"],
      tfoot: ["table"],
      caption: ["table"],
      colgroup: ["table"],
      col: ["table", "colgroup"],
      option: ["select"],
      optgroup: ["select"]
    };
    const tags = wrappers[tag ?? ""] ?? [];
    let input = html;
    for (let i = tags.length - 1; i >= 0; i--)
      input = `<${tags[i]}>${input}</${tags[i]}>`;
    let result = api.htmlStringToVNodes(`<body>${input}</body>`, Parser);
    for (const wrapper of tags) {
      const node = result.find((item) => !!item && typeof item === "object" && item.type === wrapper);
      result = node?.children ?? [];
    }
    return result;
  }
  function render(content, context2, clone = false) {
    requireMorph();
    if (isNode(content)) {
      if (content.nodeType === 11)
        return Array.from(content.childNodes).flatMap((node) => render(node, context2, clone));
      return [clone ? content.cloneNode(true) : content];
    }
    if (typeof content === "string")
      return parse(content, context2).flatMap((item) => renderValue(item, context2));
    if (content && typeof content === "object" && !("type" in content) && (Symbol.iterator in content || "length" in content)) {
      return Array.from(content).flatMap((item) => render(item, context2, clone));
    }
    return renderValue(content, context2);
  }
  function renderValue(content, context2) {
    if (content == null || typeof content === "boolean")
      return [];
    if (Array.isArray(content))
      return content.flatMap((item) => renderValue(item, context2));
    const renderer = api.getRenderer(documentOf(context2));
    if (typeof content === "string" || typeof content === "number")
      return [renderer.createTextNode(String(content))];
    const vnode = content;
    if (vnode.type === "fragment" || vnode.type === "Fragment")
      return renderValue(vnode.children ?? [], context2);
    if (typeof vnode.type !== "string")
      throw new TypeError("defuss-query: expected an intrinsic VNode with a string type");
    if (isElement2(context2) && context2.namespaceURI === "http://www.w3.org/2000/svg" && vnode.type !== "svg") {
      const holder = renderer.createElement({ type: "svg" });
      return [renderer.createElement(vnode, holder)];
    }
    return [renderer.createElement(vnode)];
  }
  function remove(node) {
    requireMorph();
    if (isElement2(node))
      api.clearDelegatedEventsDeep(node);
    node.parentNode?.removeChild(node);
  }
  function insert(target, content, position = "beforeend", clone = false) {
    requireMorph();
    const inside = position === "afterbegin" || position === "beforeend";
    const parent = inside ? isElement2(target) ? rootOf(target) : target : target.parentNode;
    if (!parent)
      return [];
    const anchor = position === "afterbegin" ? parent.firstChild : position === "beforebegin" ? target : position === "afterend" ? target.nextSibling : null;
    const created = render(content, isElement2(parent) || parent.nodeType === 11 ? parent : documentOf(parent), clone);
    for (const node of created)
      if (node === parent || node.contains(parent))
        throw new DOMException("Cannot insert an ancestor into its descendant", "HierarchyRequestError");
    for (const node of created) {
      parent.insertBefore(node, anchor);
      if (isElement2(node))
        api.handleLifecycleEventsForOnMount(node);
    }
    return created;
  }
  function replace(target, content, clone = false) {
    if (!target.parentNode)
      return [];
    const nodes = render(content, target.parentNode, clone);
    if (nodes.includes(target)) {
      if (nodes.length === 1)
        return nodes;
      throw new TypeError("defuss-query: replacement containing its target must contain only that target");
    }
    const inserted = insert(target, nodes, "beforebegin");
    remove(target);
    return inserted;
  }
  function morph2(target, content, options) {
    requireMorph();
    const snapshot = (item) => isNode(item) ? item.nodeType === 11 ? Array.from(item.childNodes, (child) => api.domNodeToVNode(child)) : api.domNodeToVNode(item) : Array.isArray(item) ? item.map(snapshot) : item;
    return api.morph(target, typeof content === "string" ? parse(content, target) : snapshot(content), options);
  }
  function text(target, value) {
    requireMorph();
    if (isElement2(target))
      morph2(target, [value]);
    else if (target.nodeType === 3 || target.nodeType === 4)
      target.nodeValue = value;
  }
  return { create: render, insert, replace, remove, morph: morph2, text };
}

// node_modules/defuss-query/dist/query.js
var _a;
var QUERY_VERSION = "0.2.1";
var brand = /* @__PURE__ */ Symbol.for("defuss-query.factory");
var nativeListeners = /* @__PURE__ */ new WeakMap();
var detachListeners = (target, names, handler) => {
  const entries = nativeListeners.get(target);
  if (!entries)
    return;
  const kept = entries.filter((entry) => {
    const match = (!names || names.includes(entry.type)) && (!handler || entry.handler === handler);
    if (match)
      target.removeEventListener(entry.type, entry.handler, entry.capture);
    return !match;
  });
  if (kept.length)
    nativeListeners.set(target, kept);
  else
    nativeListeners.delete(target);
};
var clearListeners = (target) => detachListeners(target);
var styleName = (name) => name.startsWith("--") ? name : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
var propRecord = (target) => target;
var DfQuery = class extends Array {
  // Plain Array as species: map/slice/flat would otherwise call this
  // constructor with Array's numeric length argument and break. Only the
  // explicit query methods below produce new DfQuery selections.
  static get [Symbol.species]() {
    return Array;
  }
  #runtime;
  constructor(runtime, items = []) {
    super();
    this.#runtime = runtime;
    for (const item of new Set(Array.from(items)))
      this.push(item);
  }
  #wrap(items) {
    return new _a(this.#runtime, items);
  }
  /** New selection from per-element traversal, dropping non-elements. */
  #walk(fn) {
    return this.#wrap(elements(this).flatMap((el) => Array.from(fn(el)).filter(isElement2)));
  }
  /** First element of the selection, undefined when empty or non-element. */
  #first() {
    return isElement2(this[0]) ? this[0] : void 0;
  }
  get(index) {
    return index === void 0 ? Array.from(this) : this.at(index);
  }
  /** Copy of the selection as a plain array. */
  toArray() {
    return Array.from(this);
  }
  /** Selection containing only the item at `index` (negative from end). */
  eq(index) {
    const item = this.at(index);
    return this.#wrap(item === void 0 ? [] : [item]);
  }
  /** Selection containing only the first item. */
  first() {
    return this.eq(0);
  }
  /** Selection containing only the last item. */
  last() {
    return this.eq(-1);
  }
  /** Iterate with `this` bound to the item; `false` breaks early. */
  each(callback) {
    for (let i = 0; i < this.length; i++)
      if (callback.call(this[i], i, this[i]) === false)
        break;
    return this;
  }
  find(input, thisArg) {
    if (typeof input === "function")
      return super.find(input, thisArg);
    return this.#wrap(Array.from(this).flatMap((target) => "querySelectorAll" in target ? Array.from(target.querySelectorAll(input)) : []));
  }
  filter(input, thisArg) {
    return this.#wrap(super.filter(typeof input === "string" ? (value) => isElement2(value) && value.matches(input) : input, thisArg));
  }
  /** True when any element in the selection matches the selector. */
  is(selector) {
    return this.some((el) => isElement2(el) && el.matches(selector));
  }
  /** Unique parent elements of the selection. */
  parent() {
    return this.#walk((el) => [el.parentElement]);
  }
  /** Direct child elements, optionally narrowed by selector. */
  children(selector) {
    const result = this.#wrap(Array.from(this).flatMap((el) => "children" in el ? Array.from(el.children) : []));
    return selector === void 0 ? result : result.filter(selector);
  }
  /** Nearest ancestor-or-self matching the selector, per element. */
  closest(selector) {
    return this.#walk((el) => [el.closest(selector)]);
  }
  /** Next element siblings. */
  next() {
    return this.#walk((el) => [el.nextElementSibling]);
  }
  /** Previous element siblings. */
  prev() {
    return this.#walk((el) => [el.previousElementSibling]);
  }
  attr(name, value) {
    if (arguments.length === 1)
      return this.#first()?.getAttribute(name);
    for (const el of elements(this))
      if (value === null)
        el.removeAttribute(name);
      else
        el.setAttribute(name, String(value));
    return this;
  }
  prop(name, value) {
    if (arguments.length === 1)
      return this[0] ? propRecord(this[0])[name] : void 0;
    if (["innerHTML", "outerHTML", "textContent", "innerText"].includes(name))
      throw new TypeError("defuss-query: use html(), text(), or replaceWith() for structural writes");
    for (const el of this)
      propRecord(el)[name] = value;
    return this;
  }
  data(name, value) {
    const first = this.#first();
    if (arguments.length === 1)
      return first?.dataset && Object.hasOwn(first.dataset, name) ? first.dataset[name] : void 0;
    for (const el of elements(this)) {
      if (el.dataset) {
        if (value === null)
          delete el.dataset[name];
        else
          el.dataset[name] = String(value);
      }
    }
    return this;
  }
  css(name, value) {
    if (typeof name === "string" && arguments.length === 1) {
      const el = this.#first();
      return el ? el.ownerDocument.defaultView?.getComputedStyle(el).getPropertyValue(styleName(name)) : void 0;
    }
    const entries = typeof name === "string" ? [[name, value]] : Object.entries(name);
    for (const el of elements(this))
      for (const [key, val] of entries) {
        if (el.style) {
          if (val === null)
            el.style.removeProperty(styleName(key));
          else
            el.style.setProperty(styleName(key), String(val));
        }
      }
    return this;
  }
  /** Add class tokens to every element. */
  addClass(names) {
    const list = tokens(names);
    for (const el of elements(this))
      el.classList.add(...list);
    return this;
  }
  /** Remove class tokens; no argument clears the whole class attribute. */
  removeClass(names) {
    const list = names === void 0 ? void 0 : tokens(names);
    for (const el of elements(this))
      if (list)
        el.classList.remove(...list);
      else
        el.removeAttribute("class");
    return this;
  }
  /** Toggle class tokens, optionally forced on or off. */
  toggleClass(names, force) {
    const list = tokens(names);
    for (const el of elements(this))
      for (const name of list)
        if (force === void 0)
          el.classList.toggle(name);
        else
          el.classList.toggle(name, force);
    return this;
  }
  /** True when any element carries the class. */
  hasClass(name) {
    return elements(this).some((el) => el.classList.contains(name));
  }
  val(value) {
    const controls = elements(this).filter((el) => "value" in el);
    if (arguments.length === 0) {
      const el = controls[0];
      return el?.localName === "select" && el.multiple ? Array.from(el.selectedOptions, (option) => option.value) : el?.value;
    }
    for (const el of controls) {
      if (el.localName === "select" && el.multiple) {
        const values = new Set(Array.isArray(value) ? value : value == null ? [] : [String(value)]);
        for (const option of el.options)
          option.selected = values.has(option.value);
      } else if (el.localName === "input" && ["checkbox", "radio"].includes(el.type) && Array.isArray(value)) {
        el.checked = value.includes(el.value);
      } else
        el.value = Array.isArray(value) ? value[0] ?? "" : value == null ? "" : String(value);
    }
    return this;
  }
  /**
   * FormData for a selection that is exactly one form element. Uses the
   * form's own realm constructor so cross-realm forms stay valid; an
   * optional submitter contributes its name/value.
   */
  form(submitter) {
    if (this.length !== 1 || !isElement2(this[0]) || this[0].localName !== "form")
      throw new TypeError("defuss-query: form() requires exactly one form element");
    const form = this[0];
    const Ctor = form.ownerDocument.defaultView?.FormData;
    if (!Ctor)
      throw new Error("defuss-query: form document has no FormData");
    return new Ctor(form, submitter);
  }
  /** URL-encoded string of the form's string-valued entries. */
  serialize(submitter) {
    const params = new URLSearchParams();
    for (const [name, value] of this.form(submitter))
      if (typeof value === "string")
        params.append(name, value);
    return params.toString();
  }
  morph(content, options) {
    if (options?.transition !== void 0)
      return Promise.all(elements(this).map(async (el) => {
        await this.#runtime.dom.morph(el, content, options);
      })).then(() => this);
    for (const el of elements(this))
      this.#runtime.dom.morph(el, content, options);
    return this;
  }
  html(content, options) {
    if (arguments.length === 0) {
      const el = this.#first();
      return el ? rootOf(el).innerHTML : void 0;
    }
    return this.morph(content, options);
  }
  text(value) {
    if (arguments.length === 0)
      return Array.from(this, (el) => isNode(el) ? (isElement2(el) ? rootOf(el) : el).textContent ?? "" : "").join("");
    for (const node of this)
      if (isNode(node))
        this.#runtime.dom.text(node, value == null ? "" : String(value));
    return this;
  }
  /** Remove every child by morphing in an empty list. */
  empty() {
    return this.morph([]);
  }
  /**
   * Shared write path for append/prepend/before/after/replaceWith. Live
   * node lists and fragments are snapshotted before the first write, which
   * would otherwise consume or move them mid-loop.
   */
  #insert(content, position, replace = false) {
    const input = isNode(content) && content.nodeType === 11 ? Array.from(content.childNodes) : content && typeof content === "object" && !isNode(content) && !("type" in content) && (Symbol.iterator in content || "length" in content) ? Array.from(content) : content;
    const targets = Array.from(this).filter((item) => isNode(item)).filter((node) => position === "afterbegin" || position === "beforeend" ? node.nodeType === 1 || node.nodeType === 11 : !!node.parentNode);
    return targets.flatMap((node, index) => replace ? this.#runtime.dom.replace(node, input, index !== targets.length - 1) : this.#runtime.dom.insert(node, input, position, index !== targets.length - 1));
  }
  /** Insert content as the last child of every target. */
  append(content) {
    this.#insert(content, "beforeend");
    return this;
  }
  /** Insert content as the first child of every target. */
  prepend(content) {
    this.#insert(content, "afterbegin");
    return this;
  }
  /** Insert content before every target. */
  before(content) {
    this.#insert(content, "beforebegin");
    return this;
  }
  /** Insert content after every target. */
  after(content) {
    this.#insert(content, "afterend");
    return this;
  }
  /** Replace every target with the content. */
  replaceWith(content) {
    this.#insert(content, "beforebegin", true);
    return this;
  }
  /** Insert this selection into target(s); selects the inserted nodes. */
  appendTo(target) {
    const selection = typeof target === "string" ? this.#runtime.api(target, documentOf(this[0])) : this.#runtime.api(target);
    return this.#wrap(selection.#insert(this, "beforeend"));
  }
  /**
   * Detach every node. Elements first run morph's cleanup, which removes
   * their morph-registered and on() listeners.
   */
  remove() {
    for (const node of Array.from(this).filter((item) => isNode(item)))
      this.#runtime.dom.remove(node);
    return this;
  }
  on(type, handler, options = {}) {
    if (typeof handler !== "function")
      throw new TypeError("defuss-query: on() requires a function");
    if (typeof options === "object" && Object.keys(options).some((key) => key !== "capture"))
      throw new TypeError("defuss-query: on() supports capture only; use native addEventListener for other options");
    const capture = typeof options === "boolean" ? options : !!options.capture;
    for (const target of this)
      for (const name of tokens(type)) {
        const listener = handler;
        if (isElement2(target)) {
          if (typeof this.#runtime.api.registerDelegatedEvent !== "function")
            throw new Error("defuss-query: load defuss-morph before on()");
          this.#runtime.api.onClearDelegatedEvents?.(clearListeners);
        }
        target.addEventListener(name, listener, capture);
        const entries = nativeListeners.get(target) ?? [];
        if (!entries.some((entry) => entry.type === name && entry.handler === listener && entry.capture === capture))
          entries.push({ type: name, handler: listener, capture });
        nativeListeners.set(target, entries);
      }
    return this;
  }
  off(type, handler) {
    const names = type === void 0 ? void 0 : tokens(type);
    for (const target of this)
      detachListeners(target, names, handler);
    return this;
  }
  /** Dispatch a bubbling, cancelable CustomEvent on every target. */
  trigger(type, detail) {
    for (const target of this) {
      const realm = isNode(target) ? documentOf(target).defaultView : target.window === target ? target : globalThis;
      const Ctor = realm?.CustomEvent ?? globalThis.CustomEvent;
      target.dispatchEvent(new Ctor(type, { detail, bubbles: true, cancelable: true }));
    }
    return this;
  }
};
_a = DfQuery;
function createDf$(morphApi) {
  const dollar = function(input, context2) {
    if (input == null || input === "")
      return new DfQuery(runtime);
    if (typeof input === "function") {
      const doc = documentOf(context2);
      const invoke = () => input(dollar);
      if (doc.readyState === "loading")
        doc.addEventListener("DOMContentLoaded", invoke, { once: true });
      else
        queueMicrotask(invoke);
      return new DfQuery(runtime, [doc]);
    }
    if (typeof input === "string") {
      const root = context2 ?? documentOf();
      return new DfQuery(runtime, input.trimStart().startsWith("<") ? runtime.dom.create(input, root) : root.querySelectorAll(input));
    }
    if (isTarget(input))
      return new DfQuery(runtime, [input]);
    if (typeof input === "object" && "type" in input)
      return new DfQuery(runtime, runtime.dom.create(input, context2 ?? documentOf()));
    if (typeof input === "object" && (Symbol.iterator in input || "length" in input)) {
      const items = Array.from(input);
      if (!items.every(isTarget))
        throw new TypeError("defuss-query: collections must contain EventTargets");
      return new DfQuery(runtime, items);
    }
    throw new TypeError("defuss-query: expected selector, markup, VNode, EventTarget, or target collection");
  };
  for (const key of Reflect.ownKeys(morphApi)) {
    if ([
      "name",
      "length",
      "prototype",
      "caller",
      "arguments",
      "fn",
      "dom",
      "queryVersion"
    ].includes(String(key)))
      continue;
    Object.defineProperty(dollar, key, {
      value: Reflect.get(morphApi, key),
      writable: true,
      enumerable: true,
      configurable: true
    });
  }
  const runtime = { api: dollar, dom: createDomAdapter(dollar) };
  Object.defineProperties(dollar, {
    fn: { value: DfQuery.prototype },
    dom: { value: runtime.dom },
    queryVersion: { value: QUERY_VERSION },
    [brand]: { value: true }
  });
  return dollar;
}

// node_modules/defuss-query/dist/index.js
var df$ = createDf$(dist_exports);
var dist_default = df$;

// package.json
var version = "0.3.0";

// demo/main.tsx
import { LiveDrumMachine } from "../dist/live.js";
import { tracks, stepEvents } from "./score.js";
import { readRoms } from "./rom-files.js";

// demo/download.ts
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = dist_default("#demo-download").attr("href", url).attr("download", filename);
  link[0]?.click();
  setTimeout(() => URL.revokeObjectURL(url), 2e3);
}
var errorMessage = (error) => error instanceof Error ? error.message : String(error);

// demo/tapping.tsx
import {
  TapMicrophone,
  TapGestureGrouper,
  groupTaps,
  BAND_EDGES,
  estimatePulse,
  fitCountIn,
  refineCountIn,
  anchoredClock,
  quantizeKicks
} from "../dist/tapping.js";
var isTrained = (profile) => !!profile && "templates" in profile;
var field = (event) => event.currentTarget.value;
async function analyseAudio(audio, profile) {
  const pcm = new Float32Array(audio.length);
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const data = audio.getChannelData(channel);
    for (let i = 0; i < pcm.length; i++) pcm[i] += data[i] / audio.numberOfChannels;
  }
  const worker = new Worker(new URL("./tap-file-worker.js", import.meta.url), { type: "module" });
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data);
      worker.onerror = (event) => reject(new Error(event.message));
      worker.postMessage({ pcm, profile }, [pcm.buffer]);
    });
  } finally {
    worker.terminate();
  }
}
function BandTable({ profile, mic, rate }) {
  if (!profile) return /* @__PURE__ */ jsx(Fragment, { children: "Measure the room, then tap once per cue at soft, normal and firm levels." });
  const rows = [
    ["Band (Hz)", profile.floorDb.map((_, i) => `${BAND_EDGES[i]}\u2013${Math.min(BAND_EDGES[i + 1], profile.sampleRate / 2)}`)],
    ["Room (dBFS)", profile.floorDb.map((db) => db.toFixed(1))]
  ];
  if (isTrained(profile)) rows.push(["Tap above room + spread (dB)", profile.bandSnrDb.map((db) => db.toFixed(1))]);
  const settings = mic?.settings;
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx("table", { children: /* @__PURE__ */ jsx("tbody", { children: rows.map(([title, cells]) => /* @__PURE__ */ jsxs("tr", { children: [
      /* @__PURE__ */ jsx("th", { scope: "row", children: title }),
      cells.map((value) => /* @__PURE__ */ jsx("td", { children: value }))
    ] })) }) }),
    settings && /* @__PURE__ */ jsxs("p", { children: [
      rate,
      " Hz \xB7 AGC ",
      String(settings.autoGainControl ?? "unknown"),
      " \xB7 noise suppression ",
      String(settings.noiseSuppression ?? "unknown"),
      " \xB7 echo cancellation ",
      String(settings.echoCancellation ?? "unknown")
    ] })
  ] });
}
function mountTapping(host, hooks) {
  let mic, context2, profile;
  let deviceId = "", inputs = [], surface = "Desk", profileKey = "";
  let take, takeRoll, clock = null;
  let captured = [], liveGroup = new TapGestureGrouper(), kicks = [];
  let mode = "count", gesture = "contacts", usedCount = 0, reviewNeeded = false;
  let candidates = [], candidate = 0, anchor = "";
  let bars = [], bar = 0, example = false, detailsOpen = false;
  let busy = "", epoch = 0, text = "Microphone off.";
  const chosenRoll = () => gesture === "roll" ? takeRoll : void 0;
  function played() {
    const taps = take?.taps ?? [], roll = chosenRoll();
    return roll ? groupTaps(taps, roll) : taps;
  }
  function status(value) {
    text = value;
    redraw();
  }
  function pauseExample() {
    dist_default("#tap-listen")[0]?.pause();
  }
  async function devices() {
    try {
      const media = await navigator.mediaDevices.enumerateDevices();
      inputs = media.filter((d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default");
      redraw();
    } catch {
    }
  }
  function store(result) {
    profile = result;
    try {
      localStorage.setItem(profileKey, JSON.stringify(result));
    } catch {
    }
  }
  async function run(stage, action) {
    if (busy) return;
    const generation = epoch, current = () => generation === epoch;
    busy = stage;
    redraw();
    try {
      await action(current);
    } catch (error) {
      if (current()) status(errorMessage(error));
    } finally {
      if (current()) {
        busy = "";
        redraw();
      }
    }
  }
  function receive(tap) {
    if (busy !== "record" || !liveGroup.accept(tap)) return;
    captured.push(tap);
    const times = captured.map((t) => t.time);
    if (mode === "count") {
      if (times.length < 4) return status(`Count-in \xB7 ${times.length}/4`);
      if (times.length === 4) {
        const pulse2 = fitCountIn(times);
        return status(pulse2 ? `Pulse ${pulse2.bpm.toFixed(1)} BPM. Play your kick pattern.` : "Uneven count-in. Finish and retake, or choose the grid manually.");
      }
      return status(`${times.length - 4} kick taps`);
    }
    const pulse = estimatePulse(times).candidates[0];
    status(`${times.length} taps${pulse ? " \xB7 suggested " + pulse.bpm.toFixed(1) + " BPM" : ""}`);
  }
  function disconnect() {
    epoch++;
    mic?.close();
    mic = void 0;
    if (context2 && context2.state !== "closed") void context2.close();
    context2 = void 0;
    busy = "";
    profile = void 0;
    status("Microphone off.");
  }
  function connect() {
    return run("connect", async (current) => {
      const audio = new AudioContext({ latencyHint: "interactive" });
      context2 = audio;
      let session;
      try {
        session = await TapMicrophone.open({
          context: audio,
          deviceId,
          onTap(tap) {
            if (current()) receive(tap);
          },
          onError(error) {
            if (current()) {
              disconnect();
              status(error.message);
            }
          },
          onProgress(operation, index) {
            if (!current() || index >= 8) return;
            if (operation === "distractors") status(`Make unwanted sound ${index + 1} of 8 now, e.g. one keystroke.`);
            if (operation === "train") status(`Tap ${index + 1} of 8 now \xB7 ${["soft", "normal", "firm"][index % 3]}`);
          }
        });
      } catch (error) {
        if (audio.state !== "closed") await audio.close();
        if (context2 === audio) context2 = void 0;
        throw error;
      }
      if (!current()) {
        session.close();
        return;
      }
      mic = session;
      profileKey = session.profileKey + ":" + (surface.trim() || "Desk");
      profile = void 0;
      try {
        const saved = localStorage.getItem(profileKey);
        if (saved) {
          const value = JSON.parse(saved);
          await session.setProfile(value);
          if (!current()) return;
          profile = value;
        }
      } catch {
      }
      await devices();
      if (current()) status(isTrained(profile) ? "Tap calibration restored. Ready to record." : "Stay quiet and measure the room.");
    });
  }
  function calibrate(stage) {
    const session = mic;
    if (!session) return;
    return run(stage, async (current) => {
      pauseExample();
      hooks.stop();
      if (stage === "room") {
        status("Listening to the room for 2.4 seconds. Stay quiet.");
        const room = await session.measureRoom();
        if (current()) {
          store(room);
          status("Room measured. Learn eight isolated taps on this surface.");
        }
      } else {
        const learned = stage === "train" ? await session.learnTaps() : await session.learnDistractors();
        if (!current()) return;
        store(learned);
        status(stage === "train" ? `Learned ${learned.acceptedTaps} clear taps. Ready to record.` : `Learned ${learned.distractors?.length ?? 0} unwanted impacts.`);
      }
    });
  }
  function forget() {
    try {
      localStorage.removeItem(profileKey);
    } catch {
    }
    profile = void 0;
    status("Calibration removed. Measure the room to start again.");
  }
  async function record() {
    if (busy || !mic || !isTrained(profile)) return;
    const generation = epoch;
    pauseExample();
    example = false;
    take = void 0;
    clock = null;
    captured = [];
    kicks = [];
    bars = [];
    reviewNeeded = false;
    takeRoll = profile.roll;
    liveGroup = new TapGestureGrouper(chosenRoll());
    hooks.stop();
    busy = "record";
    redraw();
    try {
      await mic.record();
      if (epoch === generation && busy === "record" && !captured.length)
        status(mode === "count" ? "Tap four even quarter notes." : "Play the kick rhythm.");
    } catch (error) {
      if (epoch === generation) {
        busy = "";
        status(errorMessage(error));
      }
    }
  }
  function quantize(grid) {
    clock = grid;
    kicks = quantizeKicks(played().slice(usedCount), grid);
    const numbers = kicks.flatMap((k) => k.step !== null && k.step >= 0 ? [Math.floor(k.step / 16)] : []);
    bars = [...new Set(numbers)].sort((a, b) => a - b);
    bar = bars[0] ?? 0;
    reviewNeeded = false;
    const free = kicks.filter((k) => k.status !== "snapped").length;
    status(`${grid.bpm.toFixed(2)} BPM \xB7 ${kicks.length} kicks \xB7 ${free} kept at original timing. The step row accepts snapped hits only.`);
  }
  function review() {
    if (!take) {
      redraw();
      return;
    }
    const hits = played(), times = hits.map((t) => t.time), count = times.slice(0, 4);
    const valid = mode === "count" && count.length === 4 && fitCountIn(count);
    usedCount = valid ? 4 : 0;
    const grid = valid ? refineCountIn(count, hits.slice(4)) : null;
    if (grid) {
      quantize(grid);
      return;
    }
    clock = null;
    kicks = [];
    bars = [];
    anchor = "";
    const projectBpm = hooks.projectTempo();
    candidates = estimatePulse(times).candidates.map((p) => ({ bpm: p.bpm, label: p.bpm.toFixed(1) + " BPM" }));
    candidates.push({ bpm: projectBpm, label: `Use project tempo \xB7 ${projectBpm} BPM` });
    candidate = candidates[0].bpm;
    reviewNeeded = true;
    status(`${times.length} taps. ${mode === "count" ? "Count-in unavailable. " : ""}Confirm the tempo and a played bar downbeat to quantize.`);
  }
  async function finish() {
    if (busy !== "record" || !mic) return;
    const generation = epoch;
    busy = "finish";
    redraw();
    try {
      const result = await mic.finish();
      if (epoch === generation) {
        take = result;
        review();
      }
    } catch (error) {
      if (epoch === generation) status(errorMessage(error));
    } finally {
      if (epoch === generation) {
        busy = "";
        redraw();
      }
    }
  }
  function confirm() {
    const hit = anchor === "" ? void 0 : played()[Number(anchor)];
    if (!hit) return;
    usedCount = 0;
    quantize(anchoredClock(candidate, hit.time, "confirmed"));
  }
  function apply() {
    if (!clock || !bars.includes(bar)) return;
    hooks.applyBar(kicks.flatMap((k) => k.step !== null && Math.floor(k.step / 16) === bar ? [k.step % 16] : []), clock.bpm);
    status(`Bar ${bar + 1} applied at ${clock.bpm.toFixed(2)} BPM.`);
  }
  function loadExample() {
    return run("example", async (current) => {
      const [calResponse, wav] = await Promise.all([fetch("./tap-example-profile.json"), fetch("./tap-example.wav")]);
      if (!calResponse.ok || !wav.ok) throw new Error("Could not load the tap example");
      const calibration = await calResponse.json();
      const audio = await new OfflineAudioContext(1, 1, calibration.sampleRate).decodeAudioData(await wav.arrayBuffer());
      const result = await analyseAudio(audio, calibration);
      if (!current()) return;
      takeRoll = calibration.roll;
      take = result;
      mode = "count";
      example = true;
      review();
    });
  }
  function loadFile(event) {
    const input = event.currentTarget, file = input.files?.[0];
    const audio = context2, calibration = profile;
    dist_default(input).val("");
    if (!file || !audio || !isTrained(calibration)) return;
    return run("file", async (current) => {
      pauseExample();
      hooks.stop();
      const buffer = await audio.decodeAudioData(await file.arrayBuffer());
      const result = await analyseAudio(buffer, calibration);
      if (!current()) return;
      example = false;
      takeRoll = calibration.roll;
      take = result;
      review();
    });
  }
  function save() {
    if (!take) return;
    const json = JSON.stringify({ version: 1, take, clock, countInHits: usedCount, roll: chosenRoll() ?? null, kicks }, null, 2);
    downloadBlob(new Blob([json], { type: "application/json" }), `defuss-tap-take-${Date.now()}.json`);
  }
  function redraw() {
    const on = !!mic?.active, calibrated = isTrained(profile), locked = !!busy;
    morph(host, /* @__PURE__ */ jsxs("section", { class: "tap-panel", "aria-labelledby": "tap-heading", children: [
      /* @__PURE__ */ jsx("h2", { id: "tap-heading", children: "Tap a kick pattern" }),
      /* @__PURE__ */ jsxs("div", { class: "tap-controls", children: [
        /* @__PURE__ */ jsxs("label", { children: [
          "Microphone ",
          /* @__PURE__ */ jsxs("select", { id: "tap-device", disabled: on || locked, onChange: (e) => {
            deviceId = field(e);
          }, children: [
            /* @__PURE__ */ jsx("option", { value: "", selected: !deviceId, children: "System default" }),
            inputs.map((input) => /* @__PURE__ */ jsx("option", { value: input.deviceId, selected: input.deviceId === deviceId, children: input.label || "Microphone" }))
          ] })
        ] }),
        /* @__PURE__ */ jsxs("label", { children: [
          "Surface ",
          /* @__PURE__ */ jsx(
            "input",
            {
              id: "tap-surface",
              value: surface,
              maxlength: "50",
              disabled: on || locked,
              onInput: (e) => {
                surface = field(e);
              }
            }
          )
        ] }),
        /* @__PURE__ */ jsx("button", { id: "tap-connect", disabled: on || locked, onClick: connect, children: "Enable microphone" }),
        /* @__PURE__ */ jsx("button", { id: "tap-example", disabled: locked, onClick: loadExample, children: "Try recorded example" }),
        /* @__PURE__ */ jsx("button", { id: "tap-off", disabled: !on, onClick: disconnect, children: "Disconnect" })
      ] }),
      /* @__PURE__ */ jsxs("div", { class: "tap-controls", children: [
        /* @__PURE__ */ jsx("button", { id: "tap-room", disabled: !on || locked, onClick: () => calibrate("room"), children: "Measure room \xB7 2.4 s" }),
        /* @__PURE__ */ jsx("button", { id: "tap-learn", disabled: !on || !profile || locked, onClick: () => calibrate("train"), children: "Learn eight taps" }),
        /* @__PURE__ */ jsx("button", { id: "tap-noise", disabled: !on || !calibrated || locked, onClick: () => calibrate("distractors"), children: "Learn unwanted impacts" }),
        /* @__PURE__ */ jsx("button", { id: "tap-forget", disabled: !on || !profile || locked, onClick: forget, children: "Forget calibration" })
      ] }),
      /* @__PURE__ */ jsxs("details", { id: "tap-profile", open: detailsOpen, onToggle: (e) => {
        detailsOpen = e.currentTarget.open;
      }, children: [
        /* @__PURE__ */ jsx("summary", { children: "Microphone calibration" }),
        /* @__PURE__ */ jsx("div", { id: "tap-bands", children: /* @__PURE__ */ jsx(BandTable, { profile, mic, rate: context2?.sampleRate }) })
      ] }),
      /* @__PURE__ */ jsxs("div", { class: "tap-controls", children: [
        /* @__PURE__ */ jsxs("label", { children: [
          "Tempo and bar start ",
          /* @__PURE__ */ jsxs("select", { id: "tap-mode", disabled: locked, onChange: (e) => {
            mode = field(e);
            review();
          }, children: [
            /* @__PURE__ */ jsx("option", { value: "count", selected: mode === "count", children: "Four quarter-note count-in" }),
            /* @__PURE__ */ jsx("option", { value: "free", selected: mode === "free", children: "Infer from kick pattern" })
          ] })
        ] }),
        /* @__PURE__ */ jsxs("label", { id: "tap-gesture-label", hidden: !(takeRoll || isTrained(profile) && profile.roll), children: [
          "Interpretation ",
          /* @__PURE__ */ jsxs(
            "select",
            {
              id: "tap-gesture",
              disabled: locked,
              onChange: (e) => {
                gesture = field(e);
                review();
              },
              children: [
                /* @__PURE__ */ jsx("option", { value: "contacts", selected: gesture === "contacts", children: "One kick per contact" }),
                /* @__PURE__ */ jsx("option", { value: "roll", selected: gesture === "roll", children: "One kick per trained roll" })
              ]
            }
          )
        ] }),
        /* @__PURE__ */ jsx("button", { id: "tap-record", disabled: !on || !calibrated || locked, onClick: record, children: "Record taps" }),
        /* @__PURE__ */ jsx("button", { id: "tap-finish", disabled: busy !== "record", onClick: finish, children: "Finish take" }),
        /* @__PURE__ */ jsxs("label", { class: "file", children: [
          "Analyze audio file",
          /* @__PURE__ */ jsx("input", { id: "tap-file", type: "file", accept: "audio/*,.wav", disabled: !calibrated || locked, onChange: loadFile })
        ] })
      ] }),
      /* @__PURE__ */ jsx("p", { id: "tap-instruction", children: mode === "count" ? "Tap four even beats, then play the kick rhythm. The next beat after the count-in starts bar one." : "Play any kick rhythm. After capture, choose the intended tempo and identify a bar downbeat." }),
      /* @__PURE__ */ jsx("audio", { id: "tap-listen", hidden: !example, controls: true, preload: "none", src: example ? "./tap-example.wav" : void 0, "aria-label": "Recorded tap example" }),
      /* @__PURE__ */ jsx("p", { role: "status", id: "tap-status", children: text }),
      /* @__PURE__ */ jsxs("div", { class: "tap-controls", id: "tap-review", hidden: !reviewNeeded, children: [
        /* @__PURE__ */ jsxs("label", { children: [
          "Tempo interpretation ",
          /* @__PURE__ */ jsx("select", { id: "tap-candidates", onChange: (e) => {
            candidate = Number(field(e));
          }, children: candidates.map((p) => /* @__PURE__ */ jsx("option", { value: String(p.bpm), selected: p.bpm === candidate, children: p.label })) })
        ] }),
        /* @__PURE__ */ jsxs("label", { children: [
          "Bar one starts on ",
          /* @__PURE__ */ jsxs("select", { id: "tap-anchor", onChange: (e) => {
            anchor = field(e);
            redraw();
          }, children: [
            /* @__PURE__ */ jsx("option", { value: "", selected: anchor === "", children: "Choose a downbeat tap" }),
            reviewNeeded && played().map((t, i) => /* @__PURE__ */ jsxs("option", { value: String(i), selected: anchor === String(i), children: [
              "Tap ",
              i + 1,
              " \xB7 ",
              t.time.toFixed(3),
              " s"
            ] }))
          ] })
        ] }),
        /* @__PURE__ */ jsx("button", { id: "tap-confirm", disabled: !take || locked || anchor === "", onClick: confirm, children: "Confirm grid" })
      ] }),
      /* @__PURE__ */ jsxs("div", { class: "tap-controls", children: [
        /* @__PURE__ */ jsxs("label", { children: [
          "Bar ",
          /* @__PURE__ */ jsx("select", { id: "tap-bar", disabled: !bars.length || locked, onChange: (e) => {
            bar = Number(field(e));
          }, children: (bars.length ? bars : [0]).map((b) => /* @__PURE__ */ jsx("option", { value: String(b), selected: b === bar, children: b + 1 })) })
        ] }),
        /* @__PURE__ */ jsx("button", { id: "tap-apply", disabled: !bars.length || locked, onClick: apply, children: "Use bar on kick row" }),
        /* @__PURE__ */ jsx("button", { id: "tap-save", disabled: !take || locked, onClick: save, children: "Save take JSON" })
      ] })
    ] }));
  }
  redraw();
  dist_default(window).on("pagehide", disconnect);
  void devices();
}

// demo/main.tsx
var voices = tracks;
var steps = Array.from({ length: 16 }, (_, i) => i);
var pattern = voices.map(([, , active]) => steps.map((step) => active.includes(step)));
var message = (text) => dist_default("#message").text(text);
var tempo = () => Math.min(240, Math.max(40, Number(dist_default("#tempo").val()) || 128));
var context;
var live;
var opening;
var roms = {};
var loadVersion = 0;
var starting = false;
var timer;
var tick = 0;
var next = 0;
var currentStep = -1;
var markers = [];
async function device() {
  if (!context || context.state === "closed") context = new AudioContext({ latencyHint: "interactive" });
  await context.resume();
  if (live) return live;
  if (opening) return opening;
  const version2 = loadVersion;
  const audio = context;
  const pending = LiveDrumMachine.open({
    context: audio,
    roms,
    oversampling: dist_default("#quality").val() === "1x" ? "1x" : "reference"
  }).then((session) => {
    if (version2 !== loadVersion) {
      session.close();
      throw new Error("Audio configuration changed");
    }
    live = session;
    session.output.connect(audio.destination);
    dist_default("#engine").addClass("on").text(
      `${session.firmware ? "Firmware v4" : "Voice mode"} \xB7 ${session.variant.toUpperCase()} \xB7 ${audio.sampleRate / 1e3} kHz`
    );
    return session;
  });
  opening = pending;
  try {
    return await pending;
  } finally {
    if (opening === pending) opening = void 0;
  }
}
function indicator(step) {
  if (currentStep === step) return;
  if (currentStep >= 0) dist_default(`#tick-${currentStep}`).removeClass("now");
  currentStep = step;
  if (step >= 0) dist_default(`#tick-${step}`).addClass("now");
}
function stop() {
  window.clearInterval(timer);
  timer = void 0;
  markers = [];
  indicator(-1);
  dist_default("#play").prop("disabled", false);
  dist_default("#stop").prop("disabled", true);
  loadVersion++;
  live?.close();
  live = void 0;
  opening = void 0;
  dist_default("#engine").removeClass("on").text("Audio off");
}
async function audition(note) {
  try {
    const session = await device();
    await session.send(Uint8Array.of(153, note, 110));
    message("");
  } catch (error) {
    message(errorMessage(error));
  }
}
function StepGrid() {
  const available = (note) => note === 42 || note === 46 ? !!roms.hihat : note === 49 ? !!roms.crash : note === 51 ? !!roms.ride : true;
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx("span", {}),
    steps.map((step) => /* @__PURE__ */ jsx("span", { id: `tick-${step}`, class: `tick${step % 4 ? "" : " beat"}${step === currentStep ? " now" : ""}`, children: step + 1 })),
    voices.map(([name, note], row) => /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx(
        "button",
        {
          class: "voice",
          disabled: !available(note),
          onClick: () => void audition(note),
          title: available(note) ? `Audition ${name}` : "Load this instrument\u2019s ROM to audition it",
          children: name
        }
      ),
      steps.map((step) => /* @__PURE__ */ jsx(
        "button",
        {
          class: `step${Math.floor(step / 4) % 2 ? " alt" : ""}${pattern[row][step] ? " on" : ""}`,
          "aria-label": `${name} step ${step + 1}`,
          "aria-pressed": String(pattern[row][step]),
          onClick: () => {
            pattern[row][step] = !pattern[row][step];
            drawGrid();
          }
        }
      ))
    ] }))
  ] });
}
function drawGrid() {
  morph(dist_default("#grid")[0], /* @__PURE__ */ jsx(StepGrid, {}));
}
function pump() {
  if (!live || !context) return;
  if (live.failure) {
    const { message: reason } = live.failure;
    stop();
    message(reason);
    return;
  }
  const stats = live.stats();
  const events = [];
  while (next < stats.renderedFrames + context.sampleRate * 0.2) {
    const step = tick++ % 16;
    const frame = Math.round(next);
    events.push(...stepEvents(pattern, step, frame));
    markers.push([frame, step]);
    next += context.sampleRate * 60 / (4 * tempo());
  }
  if (events.length) void live.schedule(events).catch((error) => {
    if (timer !== void 0) message(errorMessage(error));
  });
  while (markers.length && markers[0][0] <= stats.playedFrames) indicator(markers.shift()[1]);
  if (stats.missingFrames) message(`Live buffer missed ${stats.missingFrames} frames.`);
}
async function play() {
  if (starting || timer !== void 0) return;
  starting = true;
  dist_default("#play").prop("disabled", true);
  const version2 = loadVersion;
  try {
    const session = await device();
    if (version2 !== loadVersion) return;
    message("");
    tick = 0;
    next = session.stats().renderedFrames + 512;
    pump();
    timer = window.setInterval(pump, 25);
    dist_default("#stop").prop("disabled", false);
  } catch (error) {
    if (version2 === loadVersion) {
      stop();
      message(errorMessage(error));
    }
  } finally {
    starting = false;
  }
}
async function loadRoms(event) {
  const input = event.currentTarget;
  const files = Array.from(input.files ?? []);
  dist_default(input).val("");
  if (!files.length) return;
  try {
    const added = await readRoms(files);
    stop();
    roms = { ...roms, ...added };
    drawGrid();
    dist_default("#rom-status").text("Loaded: " + Object.keys(roms).join(", "));
    message(roms.factory && !roms.firmware ? "Load the v4 program ROM to use the factory patterns." : "");
  } catch (error) {
    message(errorMessage(error));
  }
}
function exportWav() {
  dist_default("#export").prop("disabled", true);
  message("Rendering one bar and its decay tail\u2026");
  const worker = new Worker(new URL("./export-worker.js", import.meta.url), { type: "module" });
  const done = (text) => {
    worker.terminate();
    dist_default("#export").prop("disabled", false);
    message(text);
  };
  worker.onerror = (event) => done(event.message);
  worker.onmessage = ({ data }) => {
    if (data.error) return done(data.error);
    downloadBlob(new Blob([data.bytes], { type: "audio/wav" }), `defuss-909-${Date.now()}.wav`);
    done("");
  };
  worker.postMessage({ roms, pattern, bpm: tempo() });
}
function Demo() {
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsxs("header", { children: [
      /* @__PURE__ */ jsxs("div", { class: "brand", children: [
        "defuss",
        /* @__PURE__ */ jsx("span", { children: "/" }),
        "audio"
      ] }),
      /* @__PURE__ */ jsx("div", { class: "engine", id: "engine", children: "Audio off" })
    ] }),
    /* @__PURE__ */ jsxs("h1", { children: [
      "Drum Machine",
      /* @__PURE__ */ jsx("span", { class: "model", children: "DM-909" })
    ] }),
    /* @__PURE__ */ jsxs("section", { class: "transport", "aria-label": "Transport", children: [
      /* @__PURE__ */ jsx("button", { class: "primary", id: "play", onClick: play, children: "Play pattern" }),
      /* @__PURE__ */ jsx("button", { id: "stop", disabled: true, onClick: stop, children: "Stop" }),
      /* @__PURE__ */ jsxs("label", { children: [
        "Tempo ",
        /* @__PURE__ */ jsxs("span", { children: [
          /* @__PURE__ */ jsx("input", { id: "tempo", type: "number", min: "40", max: "240", step: "0.01", value: "128" }),
          " BPM"
        ] })
      ] }),
      /* @__PURE__ */ jsxs("label", { children: [
        "Live circuit rate ",
        /* @__PURE__ */ jsxs("select", { id: "quality", onChange: stop, children: [
          /* @__PURE__ */ jsx("option", { value: "reference", children: "Reference" }),
          /* @__PURE__ */ jsx("option", { value: "1x", children: "1\xD7" })
        ] })
      ] }),
      /* @__PURE__ */ jsx("button", { id: "export", class: "export", onClick: exportWav, children: "Export WAV \u2193" })
    ] }),
    /* @__PURE__ */ jsxs("div", { class: "seq-title", children: [
      /* @__PURE__ */ jsx("h2", { children: "Step sequencer" }),
      /* @__PURE__ */ jsx("span", { children: "16 steps \xB7 4/4" })
    ] }),
    /* @__PURE__ */ jsx("div", { class: "scroll", children: /* @__PURE__ */ jsx("div", { id: "grid", role: "group", "aria-label": "Pattern editor", children: /* @__PURE__ */ jsx(StepGrid, {}) }) }),
    /* @__PURE__ */ jsx("div", { class: "note", children: "Click an instrument to play it. Click a step to edit the pattern." }),
    /* @__PURE__ */ jsx("div", { id: "tap-demo" }),
    /* @__PURE__ */ jsxs("section", { class: "roms", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h2", { children: "Local ROMs" }),
        /* @__PURE__ */ jsx("p", { id: "rom-status", children: "Analog voices ready. Load the hi-hat, crash and ride ROMs to enable the cymbals." })
      ] }),
      /* @__PURE__ */ jsxs("label", { class: "file", children: [
        "Load ROMs or ZIP",
        /* @__PURE__ */ jsx("input", { id: "roms", type: "file", multiple: true, onChange: loadRoms })
      ] })
    ] }),
    /* @__PURE__ */ jsx("output", { id: "message", "aria-live": "polite" }),
    /* @__PURE__ */ jsx("a", { id: "demo-download", hidden: true }),
    /* @__PURE__ */ jsxs("footer", { children: [
      /* @__PURE__ */ jsxs("span", { children: [
        "defuss-drum-machine ",
        version
      ] }),
      /* @__PURE__ */ jsx("a", { href: "../README.md", children: "Engine documentation \u2197" })
    ] })
  ] });
}
morph(dist_default("#dm-demo")[0], /* @__PURE__ */ jsx(Demo, {}));
dist_default(window).on("pagehide", stop);
mountTapping(dist_default("#tap-demo")[0], {
  stop,
  projectTempo: tempo,
  applyBar(indices, bpm) {
    stop();
    pattern[0] = steps.map((step) => indices.includes(step));
    drawGrid();
    dist_default("#tempo").val(String(Math.round(bpm * 100) / 100));
  }
});
