import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  ImagePlus,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AccountStatus, MediaSubmission, ReportStatus, ReportTargetType } from '../../types/database';
import { communityAdminSchema } from '../../lib/validators';
import { ModerationOutcomeError, stageLabel, uploadAndModerateMedia, UploadStage } from '../../lib/mediaModeration';
import { AppShell } from '../../components/layout/AppShell';
import { createCommunity, listCommunities } from '../../services/community.service';
import {
  getQuarantineSignedUrl,
  listAllReports,
  listAppealsForAdmin,
  listCsamIncidents,
  listMediaSubmissions,
  listModerationAuditLogs,
  listQuarantinedTextContent,
  listUsersForAdmin,
  reviewAppealDecision,
  reviewMediaSubmission,
  reviewTextContent,
  updateCsamIncidentStatus,
  updateReportStatus,
  updateUserModerationStatus,
} from '../../services/moderation.service';
import { Badge, Button, Card, Modal, PageHero, SegmentedTabs } from '../../components/ui/primitives';
import { ModerationFeedbackBanner } from '../../components/moderation/ModerationModals';

type AdminCommunityForm = z.infer<typeof communityAdminSchema>;

const inputCls = 'editorial-input px-4 py-2 text-[14px]';

function AdminNav() {
  const items = [
    { to: '/admin', label: 'Overview', end: true },
    { to: '/admin/moderation', label: 'AI & Safety Queue' },
    { to: '/admin/reports', label: 'Reports' },
    { to: '/admin/users', label: 'Users' },
    { to: '/admin/communities', label: 'Communities' },
  ];

  return (
    <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            `px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-all ${
              isActive
                ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm border border-[var(--border-hairline)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`
          }
        >
          {item.label}
        </NavLink>
      ))}
    </div>
  );
}

export function AdminDashboardPage() {
  const { data: reports = [] } = useQuery({ queryKey: ['admin-reports'], queryFn: listAllReports });
  const { data: users = [] } = useQuery({ queryKey: ['admin-users'], queryFn: listUsersForAdmin });
  const { data: communities = [] } = useQuery({
    queryKey: ['communities'],
    queryFn: () => listCommunities(),
  });
  const { data: mediaQueue = [] } = useQuery({
    queryKey: ['admin-media', 'quarantined'],
    queryFn: () => listMediaSubmissions('quarantined'),
  });
  const { data: rejectedMedia = [] } = useQuery({
    queryKey: ['admin-media', 'rejected'],
    queryFn: () => listMediaSubmissions('rejected'),
  });
  const { data: appeals = [] } = useQuery({
    queryKey: ['admin-appeals'],
    queryFn: listAppealsForAdmin,
  });

  const pendingReports = reports.filter((r) => r.status === 'pending' || r.status === 'under_review');
  const pendingAppeals = appeals.filter((a) => a.status === 'pending');

  return (
    <AppShell>
      <PageHero
        eyebrow="ADMIN TELEMETRY"
        icon={<ShieldAlert className="w-3.5 h-3.5" />}
        title="Admin & Moderation Dashboard"
        description="Monitor AI moderation queues, quarantined media, child safety holds, appeals, reports, and audit logs across oneUPONzero."
      >
        <AdminNav />
      </PageHero>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 flex flex-col gap-2">
          <span className="w-9 h-9 rounded-xl bg-amber-500/12 border border-amber-500/25 text-amber-400 flex items-center justify-center">
            <Clock className="w-4 h-4" />
          </span>
          <p className="font-display text-[28px] font-semibold text-[var(--ink-primary)] tabular-nums mt-1">
            {mediaQueue.length}
          </p>
          <p className="font-mono text-[11px] text-[var(--ink-muted)]">Quarantined media requests</p>
        </Card>

        <Card className="p-5 flex flex-col gap-2">
          <span className="w-9 h-9 rounded-xl bg-red-500/12 border border-red-500/25 text-red-400 flex items-center justify-center">
            <XCircle className="w-4 h-4" />
          </span>
          <p className="font-display text-[28px] font-semibold text-[var(--ink-primary)] tabular-nums mt-1">
            {rejectedMedia.length}
          </p>
          <p className="font-mono text-[11px] text-[var(--ink-muted)]">Rejected media uploads</p>
        </Card>

        <Card className="p-5 flex flex-col gap-2">
          <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] flex items-center justify-center">
            <Flag className="w-4 h-4" />
          </span>
          <p className="font-display text-[28px] font-semibold text-[var(--ink-primary)] tabular-nums mt-1">
            {pendingReports.length}
          </p>
          <p className="font-mono text-[11px] text-[var(--ink-muted)]">Open user reports</p>
        </Card>

        <Card className="p-5 flex flex-col gap-2">
          <span className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-500 flex items-center justify-center">
            <Users className="w-4 h-4" />
          </span>
          <p className="font-display text-[28px] font-semibold text-[var(--ink-primary)] tabular-nums mt-1">
            {pendingAppeals.length} / {users.length}
          </p>
          <p className="font-mono text-[11px] text-[var(--ink-muted)]">
            Pending appeals • {communities.length} circles
          </p>
        </Card>
      </div>

      <Card className="p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
            Trust &amp; Safety Operations Center
          </h2>
          <p className="text-[13px] text-[var(--ink-muted)] mt-1">
            Review quarantined images and videos, inspect appeals, track repeat violations, and verify CSAM escalation holds.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/moderation">
            <Button variant="primary" size="sm">
              Open AI &amp; Safety Queue
            </Button>
          </Link>
          <Link to="/admin/reports">
            <Button variant="secondary" size="sm">
              Review Reports ({pendingReports.length})
            </Button>
          </Link>
        </div>
      </Card>
    </AppShell>
  );
}

export function AdminModerationPage() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'media' | 'rejected' | 'text' | 'appeals' | 'csam' | 'logs'>('media');
  const [previewMedia, setPreviewMedia] = useState<{ submission: MediaSubmission; signedUrl: string } | null>(null);
  const [actionError, setActionError] = useState('');

  const { data: allMedia = [] } = useQuery({
    queryKey: ['admin-media', 'all'],
    queryFn: () => listMediaSubmissions('all'),
  });

  const { data: textQueue } = useQuery({
    queryKey: ['admin-quarantined-text'],
    queryFn: listQuarantinedTextContent,
  });

  const {
    data: appeals = [],
    error: appealsError,
    isLoading: appealsLoading,
  } = useQuery({
    queryKey: ['admin-appeals'],
    queryFn: listAppealsForAdmin,
  });

  const { data: csamIncidents = [] } = useQuery({
    queryKey: ['admin-csam-incidents'],
    queryFn: listCsamIncidents,
    enabled: profile?.role === 'admin',
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: listModerationAuditLogs,
  });

  const pendingOrQuarantinedMedia = allMedia.filter(
    (m) => m.moderation_status === 'quarantined' || m.moderation_status === 'pending'
  );
  const rejectedMedia = allMedia.filter((m) => m.moderation_status === 'rejected');

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-media'] });
    queryClient.invalidateQueries({ queryKey: ['admin-quarantined-text'] });
    queryClient.invalidateQueries({ queryKey: ['admin-appeals'] });
    queryClient.invalidateQueries({ queryKey: ['admin-csam-incidents'] });
    queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    queryClient.invalidateQueries({ queryKey: ['discussions'] });
  };

  const mediaMutation = useMutation({
    mutationFn: (params: { submissionId: string; decision: 'approve' | 'reject' | 'csam_escalate'; notes?: string }) =>
      reviewMediaSubmission(params),
    onSuccess: () => {
      setActionError('');
      setPreviewMedia(null);
      invalidateAll();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Action failed.'),
  });

  const textMutation = useMutation({
    mutationFn: (params: {
      targetType: 'discussion' | 'comment' | 'community' | 'profile';
      targetId: string;
      decision: 'approve' | 'reject' | 'remove';
      reason?: string;
    }) => reviewTextContent(params),
    onSuccess: () => {
      setActionError('');
      invalidateAll();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Action failed.'),
  });

  const appealMutation = useMutation({
    mutationFn: (params: { appealId: string; decision: 'approved' | 'denied'; reviewerNotes: string }) =>
      reviewAppealDecision(params),
    onSuccess: () => {
      setActionError('');
      invalidateAll();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Action failed.'),
  });

  const csamMutation = useMutation({
    mutationFn: (params: {
      incidentId: string;
      escalationStatus: 'quarantined_pending_escalation' | 'escalated_ncmec' | 'cleared_false_positive';
      notes: string;
    }) => updateCsamIncidentStatus(params),
    onSuccess: () => {
      setActionError('');
      invalidateAll();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'CSAM update failed.'),
  });

  const openQuarantinePreview = async (submission: MediaSubmission) => {
    setActionError('');
    try {
      const signedUrl = await getQuarantineSignedUrl(submission.id);
      setPreviewMedia({ submission, signedUrl });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load preview.');
    }
  };

  return (
    <AppShell>
      <PageHero
        eyebrow="AI & SAFETY OPERATIONS"
        icon={<ShieldCheck className="w-3.5 h-3.5" />}
        title="Moderation Queue & Audit Trail"
        description="Inspect quarantined media in isolated storage, resolve uncertain text holds, process appeals, and review immutable audit logs."
      >
        <div className="flex flex-col gap-3">
          <AdminNav />
          <SegmentedTabs
            ariaLabel="Moderation queue sections"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'media', label: `Quarantined Media (${pendingOrQuarantinedMedia.length})` },
              { id: 'rejected', label: `Rejected (${rejectedMedia.length})` },
              {
                id: 'text',
                label: `Held Text (${
                  (textQueue?.discussions.length ?? 0) +
                  (textQueue?.comments.length ?? 0) +
                  (textQueue?.profiles.length ?? 0)
                })`,
              },
              { id: 'appeals', label: `Appeals (${appeals.filter((a) => a.status === 'pending').length})` },
              ...(profile?.role === 'admin'
                ? [{ id: 'csam' as const, label: `Child Safety (${csamIncidents.length})` }]
                : []),
              { id: 'logs', label: 'Audit Logs' },
            ]}
          />
        </div>
      </PageHero>

      {(actionError || Boolean(appealsError)) && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-[13px] text-red-400">
          {actionError ||
            (appealsError instanceof Error
              ? appealsError.message
              : typeof appealsError === 'object' && appealsError !== null && 'message' in appealsError
              ? String((appealsError as { message?: unknown }).message)
              : 'Failed to load moderation queue.')}
        </div>
      )}

      {tab === 'media' && (
        <div className="flex flex-col gap-3">
          {pendingOrQuarantinedMedia.length === 0 ? (
            <Card className="p-6 text-[14px] text-[var(--ink-muted)]">
              No quarantined media requests waiting right now.
            </Card>
          ) : (
            pendingOrQuarantinedMedia.map((sub) => (
              <Card key={sub.id} className="p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="primary">{sub.media_type.toUpperCase()}</Badge>
                    <Badge variant="muted">{sub.purpose.replace('_', ' ')}</Badge>
                    <Badge variant="muted">{sub.moderation_status}</Badge>
                    {sub.uploader && (sub.uploader.violation_count ?? 0) > 0 && (
                      <Badge variant="error">{sub.uploader.violation_count} prior flag(s)</Badge>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                    {new Date(sub.created_at).toLocaleString()}
                  </span>
                </div>

                <p className="text-[13.5px] text-[var(--ink-primary)]">{sub.moderation_reason}</p>
                <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                  Uploader: @{sub.uploader?.username ?? sub.user_id} • Provider: {sub.ai_provider} • Flag:{' '}
                  {sub.highest_risk_category || 'pending'} ({sub.highest_risk_score.toFixed(2)})
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="secondary" onClick={() => openQuarantinePreview(sub)}>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview securely</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="success"
                    disabled={mediaMutation.isPending}
                    onClick={() =>
                      mediaMutation.mutate({ submissionId: sub.id, decision: 'approve', notes: 'Approved after review.' })
                    }
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve &amp; Publish</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={mediaMutation.isPending}
                    onClick={() =>
                      mediaMutation.mutate({
                        submissionId: sub.id,
                        decision: 'reject',
                        notes: 'Rejected for violating explicit content / community guidelines.',
                      })
                    }
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject &amp; Delete</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={mediaMutation.isPending}
                    onClick={() =>
                      mediaMutation.mutate({
                        submissionId: sub.id,
                        decision: 'csam_escalate',
                        notes: 'Escalated under zero-tolerance child safety policy.',
                      })
                    }
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>CSAM Hold &amp; Escalate</span>
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'rejected' && (
        <div className="flex flex-col gap-3">
          {rejectedMedia.length === 0 ? (
            <Card className="p-6 text-[14px] text-[var(--ink-muted)]">No rejected media uploads recorded.</Card>
          ) : (
            rejectedMedia.map((sub) => (
              <Card key={sub.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant="error">rejected</Badge>
                    <Badge variant="muted">{sub.purpose}</Badge>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      @{sub.uploader?.username ?? sub.user_id}
                    </span>
                  </div>
                  <p className="text-[13px] text-[var(--ink-primary)]">{sub.moderation_reason}</p>
                  <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                    Category: {sub.highest_risk_category || 'policy'} • Score: {sub.highest_risk_score.toFixed(2)} •{' '}
                    {new Date(sub.created_at).toLocaleString()}
                  </p>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'text' && (
        <div className="flex flex-col gap-4">
          {(textQueue?.discussions ?? []).map((d: Record<string, unknown>) => (
            <Card key={String(d.id)} className="p-5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="primary">Discussion</Badge>
                  <Badge variant="muted">{String(d.moderation_status)}</Badge>
                </div>
              </div>
              <h3 className="font-display font-semibold text-[16px] text-[var(--ink-primary)]">{String(d.title)}</h3>
              <p className="text-[13.5px] text-[var(--ink-secondary)] whitespace-pre-wrap">{String(d.content)}</p>
              <p className="font-mono text-[11px] text-[var(--ink-muted)]">Flag reason: {String(d.moderation_reason || '')}</p>
              <div className="flex gap-2 pt-1">
                <Button
                  size="sm"
                  variant="success"
                  onClick={() =>
                    textMutation.mutate({ targetType: 'discussion', targetId: String(d.id), decision: 'approve' })
                  }
                >
                  Approve &amp; Publish
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    textMutation.mutate({ targetType: 'discussion', targetId: String(d.id), decision: 'remove' })
                  }
                >
                  Remove
                </Button>
              </div>
            </Card>
          ))}

          {(textQueue?.comments ?? []).map((c: Record<string, unknown>) => (
            <Card key={String(c.id)} className="p-5 flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="primary">Comment</Badge>
                <Badge variant="muted">{String(c.moderation_status)}</Badge>
              </div>
              <p className="text-[13.5px] text-[var(--ink-secondary)]">{String(c.content)}</p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="success"
                  onClick={() =>
                    textMutation.mutate({ targetType: 'comment', targetId: String(c.id), decision: 'approve' })
                  }
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    textMutation.mutate({ targetType: 'comment', targetId: String(c.id), decision: 'remove' })
                  }
                >
                  Remove
                </Button>
              </div>
            </Card>
          ))}

          {(textQueue?.profiles ?? []).map((p: Record<string, unknown>) => (
            <Card key={String(p.id)} className="p-5 flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="primary">Profile Bio</Badge>
                <Badge variant="muted">@{String(p.username)}</Badge>
                <Badge variant="error">{String(p.moderation_status)}</Badge>
              </div>
              <p className="text-[13.5px] text-[var(--ink-secondary)]">{String(p.bio || '')}</p>
              <p className="text-[12.5px] text-[var(--ink-muted)]">Topics: {String(p.conversation_topics || '')}</p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="success"
                  onClick={() =>
                    textMutation.mutate({ targetType: 'profile', targetId: String(p.id), decision: 'approve' })
                  }
                >
                  Approve Profile Text
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    textMutation.mutate({ targetType: 'profile', targetId: String(p.id), decision: 'reject' })
                  }
                >
                  Keep Blocked
                </Button>
              </div>
            </Card>
          ))}

          {(textQueue?.discussions.length ?? 0) === 0 &&
            (textQueue?.comments.length ?? 0) === 0 &&
            (textQueue?.profiles.length ?? 0) === 0 && (
              <Card className="p-6 text-[14px] text-[var(--ink-muted)]">No held text items in queue.</Card>
            )}
        </div>
      )}

      {tab === 'appeals' && (
        <div className="flex flex-col gap-3">
          {appealsLoading ? (
            <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Loading appeals...</Card>
          ) : appeals.length === 0 ? (
            <Card className="p-6 text-[14px] text-[var(--ink-muted)]">No user appeals submitted.</Card>
          ) : (
            appeals.map((ap) => (
              <Card key={ap.id} className="p-5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="primary">{ap.target_type}</Badge>
                    <Badge variant={ap.status === 'approved' ? 'success' : ap.status === 'denied' ? 'error' : 'muted'}>
                      {ap.status}
                    </Badge>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                    @{ap.appellant?.username ?? ap.user_id}
                  </span>
                </div>
                <p className="text-[12.5px] text-[var(--ink-muted)]">Original notice: {ap.original_reason}</p>
                <p className="text-[14px] text-[var(--ink-primary)]">{ap.appeal_message}</p>
                {ap.status === 'pending' && (
                  <div className="flex gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="success"
                      disabled={appealMutation.isPending}
                      onClick={() =>
                        appealMutation.mutate({
                          appealId: ap.id,
                          decision: 'approved',
                          reviewerNotes: 'Appeal upheld after human safety review.',
                        })
                      }
                    >
                      Approve &amp; Restore
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={appealMutation.isPending}
                      onClick={() =>
                        appealMutation.mutate({
                          appealId: ap.id,
                          decision: 'denied',
                          reviewerNotes: 'Safety policy violation confirmed upon review.',
                        })
                      }
                    >
                      Deny Appeal
                    </Button>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'csam' && profile?.role === 'admin' && (
        <div className="flex flex-col gap-3">
          <Card className="p-4 border-red-500/30 bg-red-500/5 text-[13px] text-[var(--ink-secondary)]">
            <strong className="text-red-400">Zero-Tolerance Child Safety Protocol:</strong> Suspected CSAM/CSAE is NEVER
            transmitted to general-purpose moderation APIs and cannot be previewed in this console. Quarantined hashes
            and records are preserved strictly for legal / NCMEC reporting.
          </Card>
          {csamIncidents.length === 0 ? (
            <Card className="p-6 text-[14px] text-[var(--ink-muted)]">No CSAM / CSAE incidents recorded.</Card>
          ) : (
            csamIncidents.map((inc) => (
              <Card key={inc.id} className="p-5 flex flex-col gap-2 border-red-500/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="error">{inc.severity}</Badge>
                    <Badge variant="muted">{inc.detection_source}</Badge>
                  </div>
                  <Badge variant={inc.escalation_status === 'escalated_ncmec' ? 'primary' : 'error'}>
                    {inc.escalation_status}
                  </Badge>
                </div>
                <p className="font-mono text-[11.5px] text-[var(--ink-muted)] break-all">
                  SHA-256: {inc.sha256_hash || 'text-detector'} • User ID: {inc.user_id}
                </p>
                <p className="text-[13px] text-[var(--ink-primary)]">{inc.notes}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={csamMutation.isPending}
                    onClick={() =>
                      csamMutation.mutate({
                        incidentId: inc.id,
                        escalationStatus: 'escalated_ncmec',
                        notes: 'Escalated to NCMEC / law enforcement reporting queue.',
                      })
                    }
                  >
                    Mark Escalated (NCMEC)
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'logs' && (
        <div className="flex flex-col gap-2">
          {auditLogs.length === 0 ? (
            <Card className="p-6 text-[14px] text-[var(--ink-muted)]">No moderation audit logs yet.</Card>
          ) : (
            auditLogs.map((log) => (
              <Card key={log.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <ScrollText className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span className="font-mono text-[12px] font-semibold text-[var(--ink-primary)]">
                      {log.action}
                    </span>
                    <Badge variant="muted">{log.target_type}</Badge>
                    {log.new_status && <Badge variant="primary">{log.new_status}</Badge>}
                  </div>
                  <p className="text-[12.5px] text-[var(--ink-muted)]">
                    {log.reason || 'Recorded action'} • Actor: {log.actor?.username ? `@${log.actor.username}` : log.actor_type}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </Card>
            ))
          )}
        </div>
      )}

      <Modal
        open={Boolean(previewMedia)}
        onClose={() => setPreviewMedia(null)}
        title="Quarantined Media Inspection"
        subtitle="Time-limited private signed URL (never publicly accessible)."
      >
        {previewMedia && (
          <div className="flex flex-col gap-4">
            {previewMedia.submission.media_type === 'video' ? (
              <video
                src={previewMedia.signedUrl}
                controls
                className="w-full max-h-72 rounded-xl bg-black border border-[var(--border-hairline)]"
              />
            ) : (
              <img
                src={previewMedia.signedUrl}
                alt="Quarantined upload"
                className="w-full max-h-72 object-contain rounded-xl bg-black/40 border border-[var(--border-hairline)]"
              />
            )}
            <p className="text-[13px] text-[var(--ink-muted)]">
              {previewMedia.submission.moderation_reason}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                size="sm"
                variant="success"
                onClick={() =>
                  mediaMutation.mutate({
                    submissionId: previewMedia.submission.id,
                    decision: 'approve',
                  })
                }
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() =>
                  mediaMutation.mutate({
                    submissionId: previewMedia.submission.id,
                    decision: 'reject',
                  })
                }
              >
                Reject
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}

export function AdminReportsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ['admin-reports'],
    queryFn: listAllReports,
  });

  const updateMutation = useMutation({
    mutationFn: (params: {
      reportId: string;
      status: ReportStatus;
      removeTarget?: { type: ReportTargetType; id: string };
    }) =>
      updateReportStatus({
        reportId: params.reportId,
        status: params.status,
        reviewedBy: user!.id,
        removeTarget: params.removeTarget,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      queryClient.invalidateQueries({ queryKey: ['discussions'] });
      queryClient.invalidateQueries({ queryKey: ['communities'] });
    },
  });

  return (
    <AppShell>
      <PageHero
        eyebrow="MODERATION QUEUE"
        icon={<Flag className="w-3.5 h-3.5" />}
        title="Moderation Reports"
      >
        <AdminNav />
      </PageHero>

      {isLoading ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Loading reports...</Card>
      ) : reports.length === 0 ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">No reports submitted.</Card>
      ) : (
        <div className="flex flex-col gap-3">
          {reports.map((rep) => (
            <Card key={rep.id} className="p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="error">{rep.category}</Badge>
                  <Badge variant="muted">{rep.target_type}</Badge>
                </div>
                <Badge variant={rep.status === 'resolved' ? 'success' : 'primary'}>
                  {rep.status}
                </Badge>
              </div>
              <p className="text-[14px] text-[var(--ink-primary)]">{rep.reason}</p>
              <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                Reported by @{rep.reporter?.username ?? 'member'}
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    updateMutation.mutate({ reportId: rep.id, status: 'under_review' })
                  }
                >
                  Mark under review
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => updateMutation.mutate({ reportId: rep.id, status: 'dismissed' })}
                >
                  Dismiss
                </Button>
                {(rep.target_type === 'discussion' ||
                  rep.target_type === 'comment' ||
                  rep.target_type === 'community') && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() =>
                      updateMutation.mutate({
                        reportId: rep.id,
                        status: 'resolved',
                        removeTarget: { type: rep.target_type, id: rep.target_id },
                      })
                    }
                  >
                    Remove content &amp; resolve
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { data: users = [], isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: listUsersForAdmin,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: AccountStatus }) =>
      updateUserModerationStatus(id, status, `Moderator updated account to ${status}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  return (
    <AppShell>
      <PageHero
        eyebrow="USER REGISTRY"
        icon={<Users className="w-3.5 h-3.5" />}
        title="User Violation History & Moderation"
      >
        <AdminNav />
      </PageHero>

      {isLoading ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Loading users...</Card>
      ) : (
        <div className="flex flex-col gap-3">
          {users.map((u) => (
            <Card key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
                  {u.full_name}{' '}
                  <span className="font-mono text-[12px] text-[var(--ink-muted)]">
                    @{u.username}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2 mt-1">
                  <Badge variant="muted">{u.role}</Badge>
                  <Badge variant={u.account_status === 'active' ? 'success' : 'error'}>
                    {u.account_status}
                  </Badge>
                  {typeof u.violation_count === 'number' && u.violation_count > 0 && (
                    <Badge variant="error">{u.violation_count} violation(s)</Badge>
                  )}
                  {u.moderation_status && u.moderation_status !== 'approved' && (
                    <Badge variant="muted">profile: {u.moderation_status}</Badge>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => statusMutation.mutate({ id: u.id, status: 'active' })}
                >
                  Activate
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => statusMutation.mutate({ id: u.id, status: 'suspended' })}
                >
                  Suspend
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => statusMutation.mutate({ id: u.id, status: 'banned' })}
                >
                  Ban
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}

export function AdminCommunitiesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [bannerSubmissionId, setBannerSubmissionId] = useState<string | null>(null);
  const [bannerStage, setBannerStage] = useState<UploadStage>('idle');
  const [modError, setModError] = useState<ModerationOutcomeError | null>(null);

  const { data: communities = [] } = useQuery({
    queryKey: ['communities'],
    queryFn: () => listCommunities(),
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AdminCommunityForm>({
    resolver: zodResolver(communityAdminSchema),
    defaultValues: {
      languages: 'English & Multilingual',
      channelsText: '# general, # resources',
      is_private: false,
    },
  });

  const handleBannerSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    setModError(null);
    try {
      const result = await uploadAndModerateMedia({
        userId: user.id,
        file,
        purpose: 'community_banner',
        associatedText: `${watch('name') ?? ''} ${watch('description') ?? ''}`,
        onStageChange: setBannerStage,
      });
      setBannerSubmissionId(result.submissionId);
    } catch (err) {
      setBannerStage('idle');
      if (err instanceof ModerationOutcomeError) {
        setModError(err);
      }
    }
  };

  const onCreate = async (values: AdminCommunityForm) => {
    setModError(null);
    try {
      await createCommunity({
        name: values.name,
        slug: values.slug,
        category: values.category,
        description: values.description,
        languages: values.languages,
        channels: values.channelsText.split(',').map((s) => s.trim()).filter(Boolean),
        rules: values.rulesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        is_private: values.is_private,
        created_by: user!.id,
        banner_submission_id: bannerSubmissionId,
      });
      queryClient.invalidateQueries({ queryKey: ['communities'] });
      setBannerSubmissionId(null);
      setBannerStage('idle');
      reset();
    } catch (err) {
      if (err instanceof ModerationOutcomeError) {
        setModError(err);
      }
    }
  };

  return (
    <AppShell>
      <PageHero
        eyebrow="COMMUNITY REGISTRY"
        icon={<Users className="w-3.5 h-3.5" />}
        title="Manage Communities"
      >
        <AdminNav />
      </PageHero>

      <Card className="p-6 flex flex-col gap-4">
        <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
          Create community (Admin only)
        </h2>
        {modError && <ModerationFeedbackBanner error={modError} onClear={() => setModError(null)} />}
        <form onSubmit={handleSubmit(onCreate)} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <input type="text" {...register('name')} placeholder="Community name" className={inputCls} />
              {errors.name && <span className="text-[12px] text-red-500">{errors.name.message}</span>}
            </div>
            <div>
              <input type="text" {...register('slug')} placeholder="slug-name" className={inputCls} />
              {errors.slug && <span className="text-[12px] text-red-500">{errors.slug.message}</span>}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              {...register('category')}
              placeholder="Category (e.g., Space, AI)"
              className={inputCls}
            />
            <input
              type="text"
              {...register('languages')}
              placeholder="Languages"
              className={inputCls}
            />
          </div>
          <input
            type="text"
            {...register('channelsText')}
            placeholder="Channels (comma separated)"
            className={inputCls}
          />
          <textarea
            rows={2}
            {...register('description')}
            placeholder="Description"
            className={inputCls}
          />
          <textarea
            rows={2}
            {...register('rulesText')}
            placeholder="Community rules (one per line)"
            className={inputCls}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[12.5px] font-medium text-[var(--ink-primary)]">
              <ImagePlus className="w-4 h-4 text-[var(--accent)]" />
              <span>{bannerStage !== 'idle' ? stageLabel(bannerStage) : 'Upload moderated banner (optional)'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={handleBannerSelect}
              />
            </label>
            <Button type="submit" size="sm" disabled={isSubmitting}>
              Create community
            </Button>
          </div>
        </form>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {communities.map((c) => (
          <Card key={c.id} className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-display text-[15.5px] font-semibold text-[var(--ink-primary)]">
                {c.name}
              </p>
              <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                {c.category} • {c.member_count} members
              </p>
            </div>
            <Link to={`/communities/${c.id}`}>
              <Button size="sm" variant="secondary">
                Open
              </Button>
            </Link>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
