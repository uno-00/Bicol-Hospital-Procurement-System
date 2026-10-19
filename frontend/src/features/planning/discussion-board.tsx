"use client";

import { useState } from "react";
import { CornerDownRight, MessageSquare, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/data-display";
import { Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { addNotification, newId, nowIso } from "@/mock/actions";
import type { DiscussionPost, Proposal } from "@/mock/modules/planning/types";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { postDiscussion } from "@/lib/api/planning-commands";
import { actorOf, useSession } from "@/mock/session";
import { patchPlanningRecord } from "./store-ops";

/** Who is told about a new post: the proponent and the reviewing roles, never the author. */
const REVIEWER_ROLES = ["division_head", "planning_officer", "budget_officer"];

interface Thread {
  post: DiscussionPost;
  replies: DiscussionPost[];
}

function threadsOf(posts: DiscussionPost[]): Thread[] {
  const roots = posts.filter((post) => post.parentId === null).sort((a, b) => a.at.localeCompare(b.at));

  return roots.map((post) => ({ post, replies: posts.filter((reply) => reply.parentId === post.id).sort((a, b) => a.at.localeCompare(b.at)) }));
}

function Composer({ placeholder, submitLabel, onSubmit, onCancel, autoFocus = false }: { placeholder: string; submitLabel: string; onSubmit: (body: string) => void; onCancel?: () => void; autoFocus?: boolean }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (body.trim().length < 3) {
      setError("Write a comment first.");

      return;
    }

    onSubmit(body.trim());
    setBody("");
    setError(null);
  }

  return (
    <div className="space-y-2">
      <Textarea
        rows={3}
        value={body}
        placeholder={placeholder}
        autoFocus={autoFocus}
        invalid={Boolean(error)}
        aria-label={placeholder}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            submit();
          }
        }}
      />
      {error ? <p className="text-xs font-medium text-red-600">{error}</p> : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="mr-auto text-[11px] text-slate-400">Ctrl+Enter to post</span>
        {onCancel ? (
          <Button size="xs" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button size="xs" icon={Send} onClick={submit}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

function Post({ post, isReply = false, mine }: { post: DiscussionPost; isReply?: boolean; mine: boolean }) {
  return (
    <div className={cn("flex gap-2.5", isReply ? "pl-7" : "")}>
      {isReply ? <CornerDownRight className="mt-1.5 size-3.5 shrink-0 text-slate-300" aria-hidden /> : <Avatar name={post.authorName} size="xs" />}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-xs">
          <span className="font-semibold text-slate-800">
            {post.authorName}
            {mine ? <span className="ml-1 font-normal text-slate-400">(you)</span> : null}
          </span>
          <span className="text-slate-500">{post.authorRole}</span>
          <time dateTime={post.at} className="ml-auto whitespace-nowrap tabular-nums text-slate-400">
            {formatDateTime(post.at)}
          </time>
        </p>
        <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-700">{post.body}</p>
      </div>
    </div>
  );
}

/**
 * Threaded discussion between the reviewers and the proponent, kept on the
 * proposal record. Every post carries the author's name, role and time.
 * Posting is open to anyone who can see the proposal and review or edit it;
 * nothing here changes the proposal's status — decisions still go through
 * the workflow actions.
 */
export function DiscussionBoard({ proposal, className }: { proposal: Proposal; className?: string }) {
  const { user, canAny } = useSession();
  const toast = useToast();
  const [replyTo, setReplyTo] = useState<string | null>(null);

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const posts = proposal.discussion ?? [];
  const threads = threadsOf(posts);
  const canPost = canAny(["planning.proposal.endorse", "planning.proposal.review", "planning.proposal.approve", "planning.proposal.update", "planning.proposal.submit"]);

  async function post(body: string, parentId: string | null) {
    if (PLANNING_FROM_API) {
      const outcome = await postDiscussion(proposal.id, body, parentId, sessionUser.primaryRole.name);

      if (!outcome.ok) {
        toast.error("Not posted", outcome.error);
        return;
      }

      setReplyTo(null);

      return;
    }

    const at = nowIso();
    const entry: DiscussionPost = { id: newId("dp"), parentId, authorId: sessionUser.id, authorName: sessionUser.name, authorRole: sessionUser.primaryRole.name, body, at };
    const parent = parentId ? posts.find((item) => item.id === parentId) : undefined;

    patchPlanningRecord<Proposal>(
      "proposals",
      proposal.id,
      (current) => ({ discussion: [...(current.discussion ?? []), entry] }),
      actorOf(sessionUser),
      `${parent ? "Replied on" : "Commented on"} the discussion of ${proposal.number}`,
      { historyAction: parent ? `Replied to ${parent.authorName} on the discussion board` : "Commented on the discussion board" },
    );

    const recipients = new Set<string>();

    if (proposal.proponentId && proposal.proponentId !== sessionUser.id) recipients.add(proposal.proponentId);
    if (parent && parent.authorId !== sessionUser.id) recipients.add(parent.authorId);

    addNotification({
      title: `${sessionUser.name} ${parent ? "replied" : "commented"} on ${proposal.number}`,
      body: body.length > 120 ? `${body.slice(0, 117)}…` : body,
      href: routes.proposal(proposal.id),
      module: "planning",
      tone: "info",
      recipientUserIds: recipients.size > 0 ? Array.from(recipients) : undefined,
      recipientRoleCodes: recipients.size === 0 ? REVIEWER_ROLES : undefined,
    });
    toast.success(parent ? "Reply posted" : "Comment posted");
    setReplyTo(null);
  }

  return (
    <Card
      className={className}
      title="Discussion"
      description={posts.length === 0 ? "Questions and answers between the reviewers and the proponent." : `${posts.length} post${posts.length === 1 ? "" : "s"} · every post is kept with the proposal.`}
    >
      <div className="space-y-5">
        {threads.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <MessageSquare className="size-4 text-slate-400" aria-hidden />
            No comments yet.
          </p>
        ) : (
          <ul className="space-y-5">
            {threads.map(({ post: root, replies }) => (
              <li key={root.id} className="space-y-3">
                <Post post={root} mine={root.authorId === sessionUser.id} />
                {replies.map((reply) => (
                  <Post key={reply.id} post={reply} isReply mine={reply.authorId === sessionUser.id} />
                ))}
                {canPost ? (
                  replyTo === root.id ? (
                    <div className="pl-7">
                      <Composer placeholder={`Reply to ${root.authorName}…`} submitLabel="Reply" autoFocus onSubmit={(body) => post(body, root.id)} onCancel={() => setReplyTo(null)} />
                    </div>
                  ) : (
                    <button type="button" onClick={() => setReplyTo(root.id)} className="ml-7 inline-flex items-center gap-1 rounded text-xs font-medium text-slate-500 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600">
                      <CornerDownRight className="size-3.5" aria-hidden />
                      Reply
                    </button>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {canPost ? (
          <div className={cn(threads.length > 0 ? "border-t border-slate-100 pt-4" : "")}>
            <Composer placeholder={proposal.status === "draft" ? "Ask the reviewers a question…" : "Comment for the proponent or the other reviewers…"} submitLabel="Post comment" onSubmit={(body) => post(body, null)} />
          </div>
        ) : (
          <p className="text-xs text-slate-500">You can read the discussion but not post to it.</p>
        )}
      </div>
    </Card>
  );
}
