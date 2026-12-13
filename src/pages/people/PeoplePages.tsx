import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Flag,
  MapPin,
  MessageSquareText,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  UserSearch,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useNotificationPopup } from '../../contexts/NotificationPopupContext';
import { formatMemberLocation, mergeLanguageOptions } from '../../lib/languages';
import { ReportCategory } from '../../types/database';
import { AppShell } from '../../components/layout/AppShell';
import {
  formatConnectionError,
  getConnectionRelation,
  getPeopleRecommendations,
  listConnections,
  removeConnection,
  respondConnectionRequest,
  sendConnectionRequest,
} from '../../services/people.service';
import {
  getProfileByUsername,
  listUserDiscussions,
  listUserJoinedCommunities,
} from '../../services/profile.service';
import { blockUser, submitReport } from '../../services/moderation.service';
import { DiscussionCard } from '../../components/discussions/DiscussionCard';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FilterChip,
  Modal,
  PageHero,
  SegmentedTabs,
  UserAvatar,
} from '../../components/ui/primitives';

export function PeoplePage() {
  const { user } = useAuth();
  const { pushPopup } = useNotificationPopup();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<'discover' | 'requests' | 'connected'>(
    initialTab === 'requests' || initialTab === 'connected' ? initialTab : 'discover'
  );
  const [langFilter, setLangFilter] = useState<string>('All');
  const [busyTargetId, setBusyTargetId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab === 'requests' || paramTab === 'connected' || paramTab === 'discover') {
      setTab(paramTab);
    }
  }, [searchParams]);

  const selectTab = (nextTab: 'discover' | 'requests' | 'connected') => {
    setTab(nextTab);
    setActionError(null);
    if (nextTab === 'discover') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab: nextTab }, { replace: true });
    }
  };

  const { data: recommendations = [], isLoading } = useQuery({
    queryKey: ['people-recommendations', user?.id],
    queryFn: () => getPeopleRecommendations(user!.id, 40),
    enabled: Boolean(user?.id),
  });

  const { data: connections = [] } = useQuery({
    queryKey: ['connections', user?.id],
    queryFn: () => listConnections(user!.id),
    enabled: Boolean(user?.id),
  });

  const connectMutation = useMutation({
    mutationFn: (addresseeId: string) => sendConnectionRequest(user!.id, addresseeId),
    onMutate: (addresseeId) => {
      setBusyTargetId(addresseeId);
      setActionError(null);
    },
    onSuccess: (connection) => {
      queryClient.invalidateQueries({ queryKey: ['connections', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
      pushPopup({
        label: connection.status === 'accepted' ? 'CONNECTED' : 'CONNECTION',
        title:
          connection.status === 'accepted'
            ? 'You are now connected!'
            : 'Connection request sent',
        tone: 'success',
      });
    },
    onError: (err) => {
      setActionError(formatConnectionError(err));
    },
    onSettled: () => {
      setBusyTargetId(null);
    },
  });

  const respondMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'accepted' | 'rejected' }) =>
      respondConnectionRequest(id, status),
    onMutate: ({ id }) => {
      setBusyTargetId(id);
      setActionError(null);
    },
    onSuccess: (connection) => {
      queryClient.invalidateQueries({ queryKey: ['connections', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
      pushPopup({
        label: connection.status === 'accepted' ? 'CONNECTED' : 'REQUEST UPDATED',
        title:
          connection.status === 'accepted'
            ? 'Connection request accepted'
            : 'Connection request declined',
        tone: connection.status === 'accepted' ? 'success' : 'info',
      });
    },
    onError: (err) => {
      setActionError(formatConnectionError(err));
    },
    onSettled: () => {
      setBusyTargetId(null);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => removeConnection(id),
    onMutate: (id) => {
      setBusyTargetId(id);
      setActionError(null);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connections', user?.id] });
    },
    onError: (err) => {
      setActionError(formatConnectionError(err));
    },
    onSettled: () => {
      setBusyTargetId(null);
    },
  });

  const incomingRequests = connections.filter(
    (c) => c.addressee_id === user?.id && c.status === 'pending'
  );
  const outgoingRequests = connections.filter(
    (c) => c.requester_id === user?.id && c.status === 'pending'
  );
  const acceptedConnections = connections.filter((c) => c.status === 'accepted');

  const availableLanguages = useMemo(() => {
    const peerLangs = recommendations.flatMap((p) => p.languages ?? []);
    return ['All', ...mergeLanguageOptions(peerLangs).slice(0, 10)];
  }, [recommendations]);

  const filteredRecs = recommendations.filter(
    (p) => langFilter === 'All' || p.languages.includes(langFilter)
  );

  const sidebarExtras = (
    <Card className="p-4 flex flex-col gap-3">
      <h2 className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
        Filter by language
      </h2>
      <div className="flex flex-wrap gap-1.5">
        {availableLanguages.map((lang) => (
          <FilterChip
            key={lang}
            label={lang}
            selected={langFilter === lang}
            onClick={() => setLangFilter(lang)}
          />
        ))}
      </div>
    </Card>
  );

  return (
    <AppShell rightSidebarExtras={sidebarExtras}>
      <PageHero
        eyebrow="PEER SYMMETRY"
        icon={<UserSearch className="w-3.5 h-3.5" />}
        title="Discover people"
        description="Transparent matching across shared interests (60%), talk topics (25%), languages (10%), and region (5%)."
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedTabs
            ariaLabel="People sections"
            value={tab}
            onChange={selectTab}
            tabs={[
              { id: 'discover', label: 'Recommended' },
              { id: 'requests', label: `Requests (${incomingRequests.length})` },
              { id: 'connected', label: `Connections (${acceptedConnections.length})` },
            ]}
          />

          <div className="flex md:hidden flex-wrap gap-1.5">
            {availableLanguages.map((lang) => (
              <FilterChip
                key={lang}
                label={lang}
                selected={langFilter === lang}
                onClick={() => setLangFilter(lang)}
              />
            ))}
          </div>
        </div>

        {actionError && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-[13px] text-red-500">
            {actionError}
          </div>
        )}
      </PageHero>

      {tab === 'discover' && (
        <>
          {isLoading ? (
            <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Finding curious peers...</Card>
          ) : filteredRecs.length === 0 ? (
            <EmptyState
              icon={<UserSearch className="w-5 h-5" />}
              title="No matching peers yet"
              description="Update your interests or language preferences in Settings to broaden discovery."
            />
          ) : (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredRecs.map((person) => {
                const relation = getConnectionRelation(connections, user?.id, person.id);
                const isCardBusy =
                  busyTargetId === person.id ||
                  (relation.row ? busyTargetId === relation.row.id : false);
                return (
                  <Card
                    key={person.id}
                    interactive
                    className="p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex flex-col gap-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <Link
                          to={`/profile/${person.username}`}
                          className="flex items-center gap-3 min-w-0 group"
                        >
                          <UserAvatar src={person.avatar_url} name={person.full_name} size="lg" />
                          <div className="min-w-0">
                            <h2 className="font-display text-[16px] font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)] truncate transition-colors">
                              {person.full_name}
                            </h2>
                            <p className="font-mono text-[11px] text-[var(--ink-muted)] truncate">
                              @{person.username} • {formatMemberLocation(person.city, person.state)}
                            </p>
                          </div>
                        </Link>
                        <Badge variant="primary" className="tabular-nums shrink-0">
                          {person.match_percentage}% match
                        </Badge>
                      </div>

                      {/* Crimson Compatibility Meter */}
                      <div className="w-full h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B] transition-all duration-500"
                          style={{ width: `${Math.max(6, person.match_percentage)}%` }}
                        />
                      </div>

                      {person.shared_interests.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {person.shared_interests.slice(0, 4).map((tag) => (
                            <Badge key={tag}>{tag}</Badge>
                          ))}
                          {person.shared_interests.length > 4 && (
                            <Badge variant="muted">+{person.shared_interests.length - 4}</Badge>
                          )}
                        </div>
                      )}

                      {person.conversation_topics && (
                        <div className="rounded-xl bg-[var(--bg-elevated)]/80 border border-[var(--border-hairline)] p-3">
                          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent)] mb-1">
                            Talks for hours about
                          </p>
                          <p className="text-[13px] text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
                            {person.conversation_topics}
                          </p>
                        </div>
                      )}
                    </div>

                    <footer className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-hairline)]">
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                        {person.shared_communities_count} shared circles
                      </span>

                      {(relation.state === 'none' || relation.state === 'rejected') && (
                        <Button
                          size="sm"
                          disabled={isCardBusy}
                          onClick={() => connectMutation.mutate(person.id)}
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{isCardBusy ? 'Sending...' : 'Connect'}</span>
                        </Button>
                      )}
                      {relation.state === 'outgoing_pending' && relation.row && (
                        <div className="flex items-center gap-1.5">
                          <Badge variant="muted">Pending</Badge>
                          <Button
                            size="sm"
                            variant="tertiary"
                            disabled={isCardBusy}
                            onClick={() => removeMutation.mutate(relation.row!.id)}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                      {relation.state === 'incoming_pending' && relation.row && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            disabled={isCardBusy}
                            onClick={() =>
                              respondMutation.mutate({ id: relation.row!.id, status: 'accepted' })
                            }
                          >
                            Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isCardBusy}
                            onClick={() =>
                              respondMutation.mutate({ id: relation.row!.id, status: 'rejected' })
                            }
                          >
                            Decline
                          </Button>
                        </div>
                      )}
                      {relation.state === 'accepted' && <Badge variant="success">Connected</Badge>}
                    </footer>
                  </Card>
                );
              })}
            </section>
          )}
        </>
      )}

      {tab === 'requests' && (
        <section className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
              Incoming requests ({incomingRequests.length})
            </p>
            {incomingRequests.length === 0 ? (
              <EmptyState
                icon={<UserPlus className="w-5 h-5" />}
                title="No incoming requests"
                description="Incoming connection requests from fellow curious minds will appear here."
              />
            ) : (
              incomingRequests.map((req) => (
                <Card key={req.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <Link
                    to={`/profile/${req.requester?.username ?? ''}`}
                    className="flex items-center gap-3 min-w-0"
                  >
                    <UserAvatar
                      src={req.requester?.avatar_url}
                      name={req.requester?.full_name ?? 'Member'}
                    />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[var(--ink-primary)] truncate">
                        {req.requester?.full_name}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                        @{req.requester?.username} •{' '}
                        {formatMemberLocation(
                          req.requester?.city,
                          req.requester?.state,
                          req.requester?.country
                        )}
                      </p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      disabled={busyTargetId === req.id}
                      onClick={() => respondMutation.mutate({ id: req.id, status: 'accepted' })}
                    >
                      {busyTargetId === req.id ? 'Saving...' : 'Accept'}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busyTargetId === req.id}
                      onClick={() => respondMutation.mutate({ id: req.id, status: 'rejected' })}
                    >
                      Decline
                    </Button>
                  </div>
                </Card>
              ))
            )}
          </div>

          {outgoingRequests.length > 0 && (
            <div className="flex flex-col gap-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                Sent requests ({outgoingRequests.length})
              </p>
              {outgoingRequests.map((req) => (
                <Card key={req.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <Link
                    to={`/profile/${req.addressee?.username ?? ''}`}
                    className="flex items-center gap-3 min-w-0"
                  >
                    <UserAvatar
                      src={req.addressee?.avatar_url}
                      name={req.addressee?.full_name ?? 'Member'}
                    />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[var(--ink-primary)] truncate">
                        {req.addressee?.full_name}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                        @{req.addressee?.username} • Pending response
                      </p>
                    </div>
                  </Link>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busyTargetId === req.id}
                    onClick={() => removeMutation.mutate(req.id)}
                  >
                    {busyTargetId === req.id ? 'Canceling...' : 'Cancel request'}
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'connected' && (
        <section className="flex flex-col gap-3">
          {acceptedConnections.length === 0 ? (
            <EmptyState
              icon={<UserCheck className="w-5 h-5" />}
              title="No connections yet"
              description="Send connection requests to people who share your favorite discussion topics."
            />
          ) : (
            acceptedConnections.map((conn) => {
              const other = conn.requester_id === user?.id ? conn.addressee : conn.requester;
              if (!other) return null;
              return (
                <Card key={conn.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <Link to={`/profile/${other.username}`} className="flex items-center gap-3">
                    <UserAvatar src={other.avatar_url} name={other.full_name} />
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
                        {other.full_name}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                        @{other.username} •{' '}
                        {formatMemberLocation(other.city, other.state, other.country)}
                      </p>
                    </div>
                  </Link>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => removeMutation.mutate(conn.id)}
                  >
                    <UserMinus className="w-4 h-4" />
                    <span>Remove</span>
                  </Button>
                </Card>
              );
            })
          )}
        </section>
      )}
    </AppShell>
  );
}

export function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user, profile: myProfile } = useAuth();
  const { pushPopup } = useNotificationPopup();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [profileTab, setProfileTab] = useState<'overview' | 'communities' | 'discussions'>('overview');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCat, setReportCat] = useState<ReportCategory>('harassment');
  const [reportReason, setReportReason] = useState('');
  const [reportSent, setReportSent] = useState(false);
  const [profileConnectError, setProfileConnectError] = useState<string | null>(null);

  const { data: viewedProfile, isLoading } = useQuery({
    queryKey: ['profile', username],
    queryFn: () => getProfileByUsername(username!),
    enabled: Boolean(username),
  });

  const { data: connections = [] } = useQuery({
    queryKey: ['connections', user?.id],
    queryFn: () => listConnections(user!.id),
    enabled: Boolean(user?.id),
  });

  const { data: joinedCommunities = [] } = useQuery({
    queryKey: ['profile-communities', viewedProfile?.id],
    queryFn: () => listUserJoinedCommunities(viewedProfile!.id),
    enabled: Boolean(viewedProfile?.id),
  });

  const { data: userDiscussions = [] } = useQuery({
    queryKey: ['profile-discussions', viewedProfile?.id],
    queryFn: () => listUserDiscussions(viewedProfile!.id),
    enabled: Boolean(viewedProfile?.id),
  });

  const isSelf = viewedProfile?.id === user?.id;
  const relation = viewedProfile
    ? getConnectionRelation(connections, user?.id, viewedProfile.id)
    : { row: undefined, state: 'none' as const };

  const sharedInterestNames = useMemo(() => {
    if (!viewedProfile || !myProfile || isSelf) return [];
    const mySet = new Set((myProfile.interests ?? []).map((i) => i.id));
    return (viewedProfile.interests ?? []).filter((i) => mySet.has(i.id)).map((i) => i.name);
  }, [viewedProfile, myProfile, isSelf]);

  const connectMutation = useMutation({
    mutationFn: () => sendConnectionRequest(user!.id, viewedProfile!.id),
    onMutate: () => setProfileConnectError(null),
    onSuccess: (connection) => {
      queryClient.invalidateQueries({ queryKey: ['connections', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
      pushPopup({
        label: connection.status === 'accepted' ? 'CONNECTED' : 'CONNECTION',
        title:
          connection.status === 'accepted'
            ? `Connected with ${viewedProfile?.full_name ?? 'member'}`
            : `Connection request sent to ${viewedProfile?.full_name ?? 'member'}`,
        tone: 'success',
      });
    },
    onError: (err) => setProfileConnectError(formatConnectionError(err)),
  });

  const respondMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'accepted' | 'rejected' }) =>
      respondConnectionRequest(id, status),
    onMutate: () => setProfileConnectError(null),
    onSuccess: (connection) => {
      queryClient.invalidateQueries({ queryKey: ['connections', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
      pushPopup({
        label: connection.status === 'accepted' ? 'CONNECTED' : 'REQUEST UPDATED',
        title:
          connection.status === 'accepted'
            ? `Connected with ${viewedProfile?.full_name ?? 'member'}`
            : 'Connection request declined',
        tone: connection.status === 'accepted' ? 'success' : 'info',
      });
    },
    onError: (err) => setProfileConnectError(formatConnectionError(err)),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => removeConnection(id),
    onMutate: () => setProfileConnectError(null),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['connections', user?.id] }),
    onError: (err) => setProfileConnectError(formatConnectionError(err)),
  });

  const blockMutation = useMutation({
    mutationFn: () => blockUser(user!.id, viewedProfile!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['people-recommendations', user?.id] });
      navigate('/settings');
    },
  });

  const reportMutation = useMutation({
    mutationFn: () =>
      submitReport({
        reporter_id: user!.id,
        target_type: 'user',
        target_id: viewedProfile!.id,
        category: reportCat,
        reason: reportReason,
      }),
    onSuccess: () => {
      setReportSent(true);
      setReportReason('');
    },
  });

  return (
    <AppShell>
      {isLoading ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Loading profile...</Card>
      ) : !viewedProfile ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Profile not found.</Card>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Obsidian + Crimson Cover Profile Card */}
          <Card className="overflow-hidden">
            <div className="relative h-28 bg-gradient-to-r from-[#FB7185]/25 via-[#EF4444]/25 to-[#991B1B]/35 border-b border-[var(--border-hairline)] overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-45"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 20% 30%, rgba(239,68,68,0.42), transparent 55%), radial-gradient(circle at 80% 40%, rgba(190,18,60,0.38), transparent 50%)',
                }}
              />
            </div>

            <div className="p-6 -mt-12 flex flex-col gap-5 relative">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-end gap-4">
                  <UserAvatar
                    src={viewedProfile.avatar_url}
                    name={viewedProfile.full_name}
                    size="xl"
                    className="ring-4 ring-[var(--bg-card)] shadow-lg"
                  />
                  <div className="pb-1">
                    <h1 className="font-display text-[25px] font-semibold text-[var(--ink-primary)]">
                      {viewedProfile.full_name}
                    </h1>
                    <p className="font-mono text-[12px] text-[var(--ink-muted)] flex flex-wrap items-center gap-2">
                      <span>@{viewedProfile.username}</span>
                      {(viewedProfile.city || viewedProfile.state || viewedProfile.country) && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[var(--accent)]" />
                          {[viewedProfile.city, viewedProfile.state, viewedProfile.country]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      )}
                      <span>
                        • Joined{' '}
                        {new Date(viewedProfile.created_at).toLocaleDateString(undefined, {
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {isSelf ? (
                    <Link to="/settings">
                      <Button variant="secondary" size="sm">
                        Edit profile &amp; settings
                      </Button>
                    </Link>
                  ) : (
                    <>
                      {(relation.state === 'none' || relation.state === 'rejected') && (
                        <Button
                          size="sm"
                          disabled={connectMutation.isPending}
                          onClick={() => connectMutation.mutate()}
                        >
                          <UserPlus className="w-4 h-4" />
                          <span>{connectMutation.isPending ? 'Sending...' : 'Connect'}</span>
                        </Button>
                      )}
                      {relation.state === 'outgoing_pending' && relation.row && (
                        <>
                          <Badge variant="muted" className="px-3 py-1.5">
                            Request sent
                          </Badge>
                          <Button
                            size="sm"
                            variant="tertiary"
                            disabled={removeMutation.isPending}
                            onClick={() => removeMutation.mutate(relation.row!.id)}
                          >
                            Cancel
                          </Button>
                        </>
                      )}
                      {relation.state === 'incoming_pending' && relation.row && (
                        <>
                          <Button
                            size="sm"
                            disabled={respondMutation.isPending}
                            onClick={() =>
                              respondMutation.mutate({ id: relation.row!.id, status: 'accepted' })
                            }
                          >
                            <UserCheck className="w-4 h-4" />
                            <span>Accept</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={respondMutation.isPending}
                            onClick={() =>
                              respondMutation.mutate({ id: relation.row!.id, status: 'rejected' })
                            }
                          >
                            Decline
                          </Button>
                        </>
                      )}
                      {relation.state === 'accepted' && relation.row && (
                        <>
                          <Badge variant="success" className="px-3 py-1.5">
                            Connected
                          </Badge>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={removeMutation.isPending}
                            onClick={() => removeMutation.mutate(relation.row!.id)}
                          >
                            <UserMinus className="w-4 h-4" />
                            <span>Remove</span>
                          </Button>
                        </>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label="Report user"
                        onClick={() => {
                          setReportSent(false);
                          setReportOpen(true);
                        }}
                      >
                        <Flag className="w-4 h-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => blockMutation.mutate()}
                        disabled={blockMutation.isPending}
                      >
                        <Ban className="w-4 h-4" />
                        <span>Block</span>
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {profileConnectError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-[13px] text-red-500">
                  {profileConnectError}
                </div>
              )}

              <SegmentedTabs
                ariaLabel="Profile sections"
                value={profileTab}
                onChange={setProfileTab}
                tabs={[
                  { id: 'overview', label: 'Overview' },
                  { id: 'communities', label: `Circles (${joinedCommunities.length})` },
                  { id: 'discussions', label: `Discussions (${userDiscussions.length})` },
                ]}
              />
            </div>
          </Card>

          {profileTab === 'overview' && (
            <Card className="p-6 flex flex-col gap-5">
              {viewedProfile.bio && (
                <div>
                  <p className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                    About
                  </p>
                  <p className="text-[14.5px] leading-relaxed text-[var(--ink-secondary)] max-w-[68ch]">
                    {viewedProfile.bio}
                  </p>
                </div>
              )}

              {viewedProfile.conversation_topics && (
                <div className="rounded-2xl bg-gradient-to-br from-[#EF4444]/10 via-[var(--bg-elevated)] to-[#991B1B]/10 border border-[var(--accent-border)] p-4">
                  <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--accent)] mb-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>What I can talk about for hours</span>
                  </p>
                  <p className="text-[14.5px] leading-relaxed text-[var(--ink-primary)]">
                    {viewedProfile.conversation_topics}
                  </p>
                </div>
              )}

              {!isSelf && sharedInterestNames.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                    Shared interests ({sharedInterestNames.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {sharedInterestNames.map((name) => (
                      <Badge key={name} variant="primary">
                        {name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Interests &amp; languages
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(viewedProfile.interests ?? []).map((i) => (
                    <Badge key={i.id}>{i.name}</Badge>
                  ))}
                  {(viewedProfile.languages ?? []).map((lang) => (
                    <Badge key={lang} variant="muted">
                      {lang}
                    </Badge>
                  ))}
                </div>
              </div>
            </Card>
          )}

          {profileTab === 'communities' && (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {joinedCommunities.length === 0 ? (
                <div className="sm:col-span-2">
                  <EmptyState
                    icon={<Users className="w-5 h-5" />}
                    title="No joined circles yet"
                    description="Communities this member joins will appear here."
                  />
                </div>
              ) : (
                joinedCommunities.map((c) => (
                  <Link key={c.id} to={`/communities/${c.id}`}>
                    <Card interactive className="p-4 flex flex-col gap-1.5 h-full">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-display text-[15.5px] font-semibold text-[var(--ink-primary)]">
                          {c.name}
                        </p>
                        <Badge variant="primary">{c.category}</Badge>
                      </div>
                      <p className="text-[13px] text-[var(--ink-muted)] line-clamp-2">
                        {c.description}
                      </p>
                    </Card>
                  </Link>
                ))
              )}
            </section>
          )}

          {profileTab === 'discussions' && (
            <section className="flex flex-col gap-4">
              {userDiscussions.length === 0 ? (
                <EmptyState
                  icon={<MessageSquareText className="w-5 h-5" />}
                  title="No discussions yet"
                  description="Threads started by this member will appear here."
                />
              ) : (
                userDiscussions.map((d) => <DiscussionCard key={d.id} discussion={d} />)
              )}
            </section>
          )}
        </div>
      )}

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report user">
        {reportSent ? (
          <div className="flex flex-col gap-3">
            <p className="text-[14px] text-emerald-600 dark:text-emerald-400">
              User report submitted for moderator review.
            </p>
            <Button size="sm" variant="secondary" onClick={() => setReportOpen(false)}>
              Close
            </Button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              reportMutation.mutate();
            }}
            className="flex flex-col gap-3"
          >
            <select
              value={reportCat}
              onChange={(e) => setReportCat(e.target.value as ReportCategory)}
              className="editorial-input px-3 py-2 text-[14px]"
            >
              <option value="harassment">Harassment</option>
              <option value="hate_speech">Hate speech</option>
              <option value="spam">Spam</option>
              <option value="threats">Threats</option>
              <option value="other">Other</option>
            </select>
            <textarea
              rows={3}
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the issue..."
              className="editorial-input p-3 text-[14px]"
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setReportOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" type="submit" variant="danger" disabled={reportMutation.isPending}>
                Submit report
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
