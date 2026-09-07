<?php

declare(strict_types=1);

namespace App\Models;

use App\Domain\Workflow\WorkflowDefinitionSchema;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WorkflowDefinition extends Model
{
    protected $fillable = [
        'code',
        'version',
        'name',
        'status',
        'definition',
    ];

    protected function casts(): array
    {
        return [
            'definition' => 'array',
        ];
    }

    public function instances(): HasMany
    {
        return $this->hasMany(WorkflowInstance::class);
    }

    public function schema(): WorkflowDefinitionSchema
    {
        /** @var array<string, mixed> $definition */
        $definition = $this->definition;

        return WorkflowDefinitionSchema::fromArray($definition);
    }
}
