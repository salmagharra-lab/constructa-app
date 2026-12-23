"use client";

import Icon from "@/components/Icon";

/** Opens the browser's print window, where the page can be saved as PDF. */
export default function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn-ghost text-sm">
      <Icon name="print" />
      {label}
    </button>
  );
}
