import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { Node } from "@tiptap/core";
import {
  ArrowTopRightOnSquareIcon,
  ClipboardDocumentIcon,
  CheckIcon,
  PlayCircleIcon,
} from "@heroicons/react/24/outline";
import { webURL } from "./model";

function Card({ href, title }) {
  const [show, setShow] = useState(false),
    [copied, setCopied] = useState(false);
  if (!webURL(href)) return null;
  const url = new URL(href),
    host = url.hostname.replace(/^(www\.|m\.)/, "");
  const video =
    host === "youtu.be"
      ? url.pathname.slice(1)
      : host === "youtube.com"
        ? url.pathname === "/watch"
          ? url.searchParams.get("v")
          : url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]
        : null;
  const service = {
    "github.com": "GitHub",
    "figma.com": "Figma",
    "open.spotify.com": "Spotify",
    "youtube.com": "YouTube",
    "youtu.be": "YouTube",
  }[host];
  async function copy(e) {
    const el = e.currentTarget.parentElement.querySelector("small");
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      const r = document.createRange();
      r.selectNodeContents(el);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    }
  }
  return (
    <>
      <div className="ref-row">
        <a href={href} target="_blank" rel="noopener noreferrer">
          <strong>
            {title || (typeof service === "string" ? service : host)}
            <ArrowTopRightOnSquareIcon />
          </strong>
          <small>{href}</small>
        </a>
        <button
          type="button"
          aria-label={copied ? "Copiado" : "Copiar endereço"}
          title="Copiar endereço"
          onClick={copy}
        >
          {copied ? <CheckIcon /> : <ClipboardDocumentIcon />}
        </button>
      </div>
      {video &&
        /^[\w-]{11}$/.test(video) &&
        (show ? (
          <iframe
            title="Vídeo do YouTube"
            src={"https://www.youtube-nocookie.com/embed/" + video}
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            className="preview-video"
            onClick={() => setShow(true)}
          >
            <PlayCircleIcon />
            Carregar vídeo
          </button>
        ))}
    </>
  );
}
export const Reference = Node.create({
  name: "reference",
  group: "block",
  atom: true,
  addAttributes() {
    return { href: { default: "" }, title: { default: "" } };
  },
  renderHTML({ node }) {
    return ["a", { href: webURL(node.attrs.href) }, node.attrs.href];
  },
  renderText({ node }) {
    return node.attrs.href;
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("section");
      dom.className = "ref-card";
      dom.contentEditable = "false";
      const root = createRoot(dom);
      root.render(<Card {...node.attrs} />);
      return {
        dom,
        ignoreMutation: () => true,
        stopEvent: (e) => !!e.target.closest("button,a,iframe"),
        destroy: () => queueMicrotask(() => root.unmount()),
      };
    };
  },
});
