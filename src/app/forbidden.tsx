import Link from "next/link";
import { messages } from "@/i18n/messages";

export default function Forbidden() {
  return (
    <div className="error-page">
      <div className="error-card">
        <div className="error-brand" aria-hidden="true">
          <span className="error-brand-mark">G</span>
        </div>
        <span className="error-status">{messages.errors.forbiddenStatus}</span>
        <h1 className="error-title">{messages.errors.forbiddenTitle}</h1>
        <p className="error-body">{messages.errors.forbiddenBody}</p>
        <div className="error-actions">
          <Link href="/trees" className="btn btn-primary">
            {messages.errors.backTrees}
          </Link>
          <Link href="/login" className="btn btn-ghost">
            {messages.errors.backHome}
          </Link>
        </div>
      </div>
    </div>
  );
}