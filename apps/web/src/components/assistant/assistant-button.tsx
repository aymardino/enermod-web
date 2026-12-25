"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { MessageSquare } from "lucide-react";
import { openAssistant, useAssistant } from "@/components/assistant/assistant-store";
import { cn } from "@/lib/utils";

/** The button that opens the assistant: in the header from 640px, in the menu sheet on phones. */
export function AssistantButton({ className, onOpen }: { className?: string; onOpen?: () => void }) {
  const t = useTranslations("assistant");
  return (
    <button
      type="button"
      data-assistant-trigger
      aria-haspopup="dialog"
      onClick={() => { onOpen?.(); openAssistant(); }}
      className={cn("inline-flex items-center gap-2 whitespace-nowrap font-medium text-foreground hover:underline hover:underline-offset-4", className)}
    >
      <MessageSquare className="size-[18px] shrink-0" strokeWidth={1.5} aria-hidden="true" />
      {t("short")}
    </button>
  );
}

const Panel = dynamic(() => import("@/components/assistant/assistant-widget").then((m) => m.AssistantPanel), { ssr: false });

/** The panel's code is only fetched the first time someone opens it; it then stays mounted, so the
 *  conversation is kept when the panel is closed. */
export function Assistant() {
  const { open } = useAssistant();
  const [used, setUsed] = useState(false);
  if (open && !used) setUsed(true);
  return used ? <Panel /> : null;
}
