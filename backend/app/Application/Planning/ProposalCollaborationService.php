<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Domain\Audit\AuditRecord;
use App\Models\ProjectProposal;
use App\Models\ProposalDiscussionPost;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Ulid;
use Illuminate\Http\UploadedFile;

/** Discussion posts and supporting documents on a project proposal. */
final class ProposalCollaborationService
{
    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly PlanningAttachmentService $attachments,
    ) {}

    public function post(ProjectProposal $proposal, string $body, ?string $parentId, ?string $authorRole, User $actor, ?string $requestId): ProposalDiscussionPost
    {
        $this->authorization->authorize($actor, 'planning.proposal.discuss', (int) $proposal->office_id, 'planning');

        if (trim($body) === '') {
            throw new BusinessValidationException('DISCUSSION_BODY_REQUIRED', 'Write a message before posting.', ['body' => ['The message is empty.']]);
        }

        if ($parentId !== null && ! ProposalDiscussionPost::query()->where('project_proposal_id', $proposal->id)->whereKey($parentId)->exists()) {
            throw new BusinessValidationException('DISCUSSION_PARENT_UNKNOWN', 'The post being answered is not on this proposal.', ['parent_id' => ['Unknown post.']]);
        }

        $post = ProposalDiscussionPost::query()->create([
            'id' => Ulid::generate()->toString(),
            'project_proposal_id' => $proposal->id,
            'parent_id' => $parentId,
            'author_id' => $actor->id,
            'author_role' => $authorRole,
            'body' => trim($body),
        ]);

        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: 'planning.proposal.discussion_posted',
            entityType: 'project_proposal',
            entityId: $proposal->id,
            officeId: $proposal->office_id,
            newData: ['post_id' => $post->id, 'parent_id' => $parentId],
            requestId: $requestId,
        ));

        return $post;
    }

    public function attachDocument(ProjectProposal $proposal, string $kind, ?string $reviewBy, UploadedFile $file, User $actor, ?string $requestId): void
    {
        $this->authorization->authorize($actor, 'planning.proposal.view', (int) $proposal->office_id, 'planning');
        $this->attachments->attachToRecord('project_proposal', $proposal->id, $kind, $reviewBy, (int) $proposal->office_id, $file, $actor, $requestId);
    }
}
