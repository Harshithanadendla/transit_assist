import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useA11y } from "../lib/context";

export default function Modal({ title, onClose, children, label }) {
  const ref = useRef(null), prev = useRef(null), { reduce } = useA11y();
  useEffect(() => {
    prev.current = document.activeElement;
    const el = ref.current;
    const f = () => el.querySelectorAll("button,[href],input,select,textarea,[tabindex]:not([tabindex='-1'])");
    f()[0]?.focus();
    const key = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const n = f(); if (!n.length) return;
        const first = n[0], last = n[n.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); prev.current?.focus?.(); };
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div ref={ref} className="modal" role="dialog" aria-modal="true" aria-label={label || title}
        initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <h2>{title}</h2>
        {children}
      </motion.div>
    </div>
  );
}
