import { Link, NavLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Flag, ShieldAlert, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AccountStatus, ReportStatus } from '../../types/database';
import { communityAdminSchema } from '../../lib/validators';
import { AppShell } from '../../components/layout/AppShell';
import { createCommunity, listCommunities } from '../../services/community.service';
import {
  listAllReports,
  listUsersForAdmin,
  updateReportStatus,
  updateUserModerationStatus,
} from '../../services/moderation.service';
import { Badge, Button, Card, PageHero } from '../../components/ui/primitives';

type AdminCommunityForm = z.infer<typeof communityAdminSchema>;

const inputCls = 'editorial-input px-4 py-2 text-[14px]';

function AdminNav() {
  const items = [
    { to: '/admin', label: 'Overview', end: true },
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

  const pendingReports = reports.filter((r) => r.status === 'pending' || r.status === 'under_review');

  return (
    <AppShell>
      <PageHero
        eyebrow="ADMIN TELEMETRY"
        icon={<ShieldAlert className="w-3.5 h-3.5" />}
        title="Admin & Moderation Dashboard"
        description="Monitor safety reports, user standing, and community circles across oneUPONzero."
      >
        <AdminNav />
      </PageHero>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 flex flex-col gap-2">
          <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] flex items-center justify-center">
            <Flag className="w-4 h-4" />
          </span>
          <p className="font-display text-[28px] font-semibold text-[var(--ink-primary)] tabular-nums mt-1">
            {pendingReports.length}
          </p>
          <p className="font-mono text-[11px] text-[var(--ink-muted)]">Open reports</p>
        </Card>
        <Card className="p-5 flex flex-col gap-2">
          <span className="w-9 h-9 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-500 flex items-center justify-center">
            <ShieldAlert className="w-4 h-4" />
          </span>
          <p className="font-display text-[28px] font-semibold text-[var(--ink-primary)] tabular-nums mt-1">
            {users.length}
          </p>
          <p className="font-mono text-[11px] text-[var(--ink-muted)]">Registered profiles</p>
        </Card>
        <Card className="p-5 flex flex-col gap-2">
          <span className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-500 flex items-center justify-center">
            <Users className="w-4 h-4" />
          </span>
          <p className="font-display text-[28px] font-semibold text-[var(--ink-primary)] tabular-nums mt-1">
            {communities.length}
          </p>
          <p className="font-mono text-[11px] text-[var(--ink-muted)]">Active communities</p>
        </Card>
      </div>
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
      removeTarget?: { type: 'user' | 'discussion' | 'comment'; id: string };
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
                {(rep.target_type === 'discussion' || rep.target_type === 'comment') && (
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
      updateUserModerationStatus(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  return (
    <AppShell>
      <PageHero
        eyebrow="USER REGISTRY"
        icon={<Users className="w-3.5 h-3.5" />}
        title="User Moderation"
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
                <div className="flex gap-2 mt-1">
                  <Badge variant="muted">{u.role}</Badge>
                  <Badge variant={u.account_status === 'active' ? 'success' : 'error'}>
                    {u.account_status}
                  </Badge>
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

  const { data: communities = [] } = useQuery({
    queryKey: ['communities'],
    queryFn: () => listCommunities(),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AdminCommunityForm>({
    resolver: zodResolver(communityAdminSchema),
    defaultValues: {
      languages: 'English & Multilingual',
      channelsText: '# general, # resources',
      is_private: false,
    },
  });

  const onCreate = async (values: AdminCommunityForm) => {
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
    });
    queryClient.invalidateQueries({ queryKey: ['communities'] });
    reset();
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
          <div className="flex justify-end">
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
