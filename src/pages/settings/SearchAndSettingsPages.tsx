import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, LogOut, Palette, Plus, Search, Shield, Sparkles, Upload, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { formatMemberLocation } from '../../lib/languages';
import { PreferredLanguage } from '../../types/database';
import { AppShell } from '../../components/layout/AppShell';
import { globalSearch } from '../../services/search.service';
import {
  listAllInterests,
  updateProfile,
  updateUserInterestsAndLanguages,
  uploadAvatar,
} from '../../services/profile.service';
import { updatePassword } from '../../services/auth.service';
import { listBlockedUsers, listMyAppeals, listMyMediaSubmissions, unblockUser } from '../../services/moderation.service';
import { ModerationOutcomeError, stageLabel, UploadStage } from '../../lib/mediaModeration';
import { AppealModal, ModerationFeedbackBanner } from '../../components/moderation/ModerationModals';
import { DiscussionCard } from '../../components/discussions/DiscussionCard';
import { OpenAlexTopicModal } from '../../components/interests/OpenAlexTopicModal';
import { LanguagePicker } from '../../components/ui/LanguagePicker';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import SquishSwitch from '../../components/ui/SquishSwitch';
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

const inputCls = 'editorial-input px-3.5 py-2.5 text-[14px]';

export function GlobalSearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [queryText, setQueryText] = useState(searchParams.get('q') ?? '');
  const [scope, setScope] = useState<'all' | 'people' | 'communities' | 'discussions' | 'interests'>('all');
  const debouncedQuery = useDebounce(queryText, 300);

  const { data, isFetching } = useQuery({
    queryKey: ['global-search', debouncedQuery],
    queryFn: () => globalSearch(debouncedQuery),
    enabled: debouncedQuery.trim().length > 0,
  });

  const handleQueryChange = (val: string) => {
    setQueryText(val);
    setSearchParams(val.trim() ? { q: val } : {});
  };

  const hasResults =
    (data?.people.length ?? 0) +
      (data?.communities.length ?? 0) +
      (data?.discussions.length ?? 0) +
      (data?.interests.length ?? 0) >
    0;

  return (
    <AppShell>
      <PageHero
        eyebrow="GLOBAL INDEX"
        icon={<Search className="w-3.5 h-3.5" />}
        title="Search oneUPONzero"
        description="Find people, circles, discussions, and topics across the network."
      >
        <label className="relative flex items-center">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 pointer-events-none" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Search people, communities, discussions, or interests..."
            className="editorial-input pl-10 pr-4 py-2.5 text-[14px]"
          />
        </label>

        <SegmentedTabs
          ariaLabel="Search category filter"
          value={scope}
          onChange={setScope}
          tabs={[
            { id: 'all', label: 'All results' },
            { id: 'people', label: 'People' },
            { id: 'communities', label: 'Circles' },
            { id: 'discussions', label: 'Discussions' },
            { id: 'interests', label: 'Topics' },
          ]}
        />
      </PageHero>

      {!debouncedQuery.trim() ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title="Search across oneUPONzero"
          description="Type an interest, city, community name, or discussion keyword."
        />
      ) : isFetching ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Searching...</Card>
      ) : !hasResults ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title={`No results for "${debouncedQuery}"`}
          description="Try a broader topic like Space, Mythology, Philosophy, or Artificial Intelligence."
        />
      ) : (
        <div className="flex flex-col gap-6">
          {(scope === 'all' || scope === 'communities') && (data?.communities.length ?? 0) > 0 && (
            <section className="flex flex-col gap-2.5">
              <h2 className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                Communities
              </h2>
              {data!.communities.map((c) => (
                <Link key={c.id} to={`/communities/${c.id}`}>
                  <Card interactive className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-display text-[15.5px] font-semibold text-[var(--ink-primary)]">
                        {c.name}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                        {c.member_count} members • {c.languages}
                      </p>
                    </div>
                    <Badge variant="primary">{c.category}</Badge>
                  </Card>
                </Link>
              ))}
            </section>
          )}

          {(scope === 'all' || scope === 'people') && (data?.people.length ?? 0) > 0 && (
            <section className="flex flex-col gap-2.5">
              <h2 className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                People
              </h2>
              {data!.people.map((p) => (
                <Link key={p.id} to={`/profile/${p.username}`}>
                  <Card interactive className="p-4 flex items-center gap-3">
                    <UserAvatar src={p.avatar_url} name={p.full_name} />
                    <div>
                      <p className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
                        {p.full_name}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                        @{p.username} • {formatMemberLocation(p.city, p.state, p.country)}
                      </p>
                    </div>
                  </Card>
                </Link>
              ))}
            </section>
          )}

          {(scope === 'all' || scope === 'discussions') && (data?.discussions.length ?? 0) > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                Discussions
              </h2>
              {data!.discussions.map((d) => (
                <DiscussionCard key={d.id} discussion={d} />
              ))}
            </section>
          )}

          {(scope === 'all' || scope === 'interests') && (data?.interests.length ?? 0) > 0 && (
            <section className="flex flex-col gap-2.5">
              <h2 className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                Topics
              </h2>
              <div className="flex flex-wrap gap-2">
                {data!.interests.map((i) => (
                  <FilterChip key={i.id} label={i.name} onClick={() => handleQueryChange(i.name)} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </AppShell>
  );
}

export function SettingsPage() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [stateName, setStateName] = useState(profile?.state ?? '');
  const [country, setCountry] = useState(profile?.country ?? '');
  const [topics, setTopics] = useState(profile?.conversation_topics ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [isDiscoverable, setIsDiscoverable] = useState(profile?.is_discoverable ?? true);
  const [emailDigest, setEmailDigest] = useState(profile?.email_digest ?? true);
  const [selectedInterestIds, setSelectedInterestIds] = useState<string[]>(
    profile?.interests?.map((i) => i.id) ?? []
  );
  const [languages, setLanguages] = useState<PreferredLanguage[]>(
    profile?.languages ?? ['English']
  );

  const [newPassword, setNewPassword] = useState('');
  const [interestSearch, setInterestSearch] = useState('');
  const [customTopicOpen, setCustomTopicOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [modError, setModError] = useState<ModerationOutcomeError | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarStage, setAvatarStage] = useState<UploadStage>('idle');
  const [appealTarget, setAppealTarget] = useState<{ type: 'media' | 'profile'; id: string; reason: string } | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const resetFeedback = () => {
    setStatusMessage(null);
    setErrorMessage(null);
    setModError(null);
  };

  const formatSaveError = (err: unknown, fallback: string) => {
    if (err instanceof Error && err.message) return err.message;
    if (typeof err === 'object' && err !== null && 'message' in err) {
      const msg = String((err as { message?: unknown }).message ?? '').trim();
      if (msg) return msg;
    }
    return fallback;
  };

  const { data: myMediaSubmissions = [] } = useQuery({
    queryKey: ['my-media-submissions', user?.id],
    queryFn: () => listMyMediaSubmissions(user!.id),
    enabled: Boolean(user?.id),
  });

  const { data: myAppeals = [] } = useQuery({
    queryKey: ['my-appeals', user?.id],
    queryFn: () => listMyAppeals(user!.id),
    enabled: Boolean(user?.id),
  });

  const { data: allInterests = [] } = useQuery({
    queryKey: ['interests'],
    queryFn: listAllInterests,
  });

  const groupedInterests = useMemo(() => {
    const q = interestSearch.trim().toLowerCase();
    const groups = new Map<string, typeof allInterests>();
    for (const item of allInterests) {
      if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) {
        continue;
      }
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries());
  }, [allInterests, interestSearch]);

  const { data: blockedList = [] } = useQuery({
    queryKey: ['blocked-users', user?.id],
    queryFn: () => listBlockedUsers(user!.id),
    enabled: Boolean(user?.id),
  });

  const unblockMutation = useMutation({
    mutationFn: (blockedId: string) => unblockUser(user!.id, blockedId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blocked-users', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['people-recommendations', user?.id] });
    },
  });

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || savingProfile) return;
    resetFeedback();
    setSavingProfile(true);
    try {
      await updateProfile(user.id, {
        full_name: fullName,
        username: username.toLowerCase(),
        city,
        state: stateName,
        country,
        conversation_topics: topics,
        bio,
        is_discoverable: isDiscoverable,
        email_digest: emailDigest,
      });
      await updateUserInterestsAndLanguages(user.id, selectedInterestIds, languages);
      await refreshProfile();
      setStatusMessage('Profile and preferences updated.');
    } catch (err) {
      if (err instanceof ModerationOutcomeError) {
        setModError(err);
      } else {
        setErrorMessage(formatSaveError(err, 'Unable to save profile'));
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    resetFeedback();
    try {
      await uploadAvatar(user.id, file, setAvatarStage);
      await refreshProfile();
      queryClient.invalidateQueries({ queryKey: ['my-media-submissions', user.id] });
      setStatusMessage('Profile picture verified and updated.');
      window.setTimeout(() => setAvatarStage('idle'), 1500);
    } catch (err) {
      setAvatarStage('idle');
      queryClient.invalidateQueries({ queryKey: ['my-media-submissions', user.id] });
      if (err instanceof ModerationOutcomeError) {
        setModError(err);
      } else {
        setErrorMessage(formatSaveError(err, 'Avatar upload failed'));
      }
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setStatusMessage('Password updated successfully.');
    } catch (err) {
      setErrorMessage(formatSaveError(err, 'Password change failed'));
    }
  };

  return (
    <AppShell>
      <PageHero
        eyebrow="WORKSPACE PREFERENCES"
        icon={<User className="w-3.5 h-3.5" />}
        title="Settings & preferences"
        description="Customize appearance, edit your public curiosity profile, manage topics, and configure privacy."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              await signOut();
              navigate('/');
            }}
          >
            <LogOut className="w-4 h-4" />
            <span>Log out</span>
          </Button>
        }
      >
        <div className="flex flex-wrap gap-2 text-[12px]">
          {[
            { href: '#appearance', label: 'Appearance', icon: Palette },
            { href: '#profile', label: 'Profile', icon: User },
            { href: '#topics', label: 'Topics', icon: Sparkles },
            { href: '#privacy', label: 'Privacy', icon: Shield },
            { href: '#security', label: 'Security', icon: Lock },
          ].map((sec) => {
            const Icon = sec.icon;
            return (
              <a
                key={sec.href}
                href={sec.href}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent-border)] transition-colors"
              >
                <Icon className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>{sec.label}</span>
              </a>
            );
          })}
        </div>
      </PageHero>

      {statusMessage && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-[13px] text-emerald-700 dark:text-emerald-400">
          {statusMessage}
        </div>
      )}
      {modError && (
        <ModerationFeedbackBanner error={modError} onClear={() => setModError(null)} />
      )}
      {errorMessage && (
        <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-[13px] text-red-500">
          {errorMessage}
        </div>
      )}

      <div id="appearance">
        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">
                Appearance
              </h2>
              <p className="text-[13px] text-[var(--ink-muted)]">
                Switch between Dark Mode and Light Mode across oneUPONzero.
              </p>
            </div>
          </div>
          <ThemeToggle />
        </Card>
      </div>

      <form onSubmit={handleSaveProfile} className="flex flex-col gap-5">
        <div id="profile">
          <Card className="p-6 flex flex-col gap-4">
            <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
              Profile details
            </h2>

            <div className="flex flex-wrap items-center gap-4 p-4 rounded-2xl bg-[var(--bg-elevated)]/70 border border-[var(--border-hairline)]">
              <UserAvatar src={profile?.avatar_url} name={fullName || 'Member'} size="lg" />
              <div className="flex flex-col gap-1">
                <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[13px] font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors w-fit">
                  <Upload className="w-4 h-4 text-[var(--accent)]" />
                  <span>{avatarStage !== 'idle' ? stageLabel(avatarStage) : 'Change avatar'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={handleAvatarUpload}
                  />
                </label>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  Uploads are screened in private quarantine before becoming public.
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Full name</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputCls}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Username</span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className={inputCls}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-[var(--ink-secondary)]">City</span>
                <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-[var(--ink-secondary)]">State</span>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className={inputCls}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Country</span>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className={inputCls}
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
                What can you talk about for hours?
              </span>
              <textarea
                rows={3}
                value={topics}
                onChange={(e) => setTopics(e.target.value)}
                className={inputCls}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Bio</span>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className={inputCls}
              />
            </label>
          </Card>
        </div>

        <div id="topics">
          <Card className="p-6 flex flex-col gap-4">
            <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
              Interests &amp; languages
            </h2>
            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Languages</span>
              <LanguagePicker languages={languages} onChange={setLanguages} />
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
                  Topics ({selectedInterestIds.length} selected)
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setCustomTopicOpen(true)}
                >
                  <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>OpenAlex / Custom topic</span>
                </Button>
              </div>

              <label className="relative flex items-center">
                <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 pointer-events-none" />
                <input
                  type="search"
                  value={interestSearch}
                  onChange={(e) => setInterestSearch(e.target.value)}
                  placeholder="Filter topics (e.g. Mythology, Quantum Physics, Chess, Anime)..."
                  className="editorial-input pl-10 pr-4 py-2 text-[13.5px]"
                />
              </label>

              {groupedInterests.length === 0 ? (
                <p className="text-[13px] text-[var(--ink-muted)]">
                  No matching topics found. Try adding a topic via OpenAlex!
                </p>
              ) : (
                <div className="rounded-2xl bg-[var(--bg-elevated)]/55 border border-[var(--border-hairline)] p-4 flex flex-col gap-4 max-h-[360px] overflow-y-auto">
                  {groupedInterests.map(([category, items]) => (
                    <div key={category} className="flex flex-col gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--accent)]">
                        {category}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {items.map((item) => (
                          <FilterChip
                            key={item.id}
                            label={item.name}
                            selected={selectedInterestIds.includes(item.id)}
                            onClick={() =>
                              setSelectedInterestIds((prev) =>
                                prev.includes(item.id)
                                  ? prev.filter((id) => id !== item.id)
                                  : [...prev, item.id]
                              )
                            }
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        <div id="privacy">
          <Card className="p-6 flex flex-col gap-4">
            <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
              Privacy &amp; notifications
            </h2>
            <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[var(--bg-elevated)]/60 border border-[var(--border-hairline)]">
              <div>
                <p className="text-[14px] font-medium text-[var(--ink-primary)]">
                  Discoverable by shared interests
                </p>
                <p className="text-[13px] text-[var(--ink-muted)]">
                  Allow matched peers to see your profile in Discover People.
                </p>
              </div>
              <SquishSwitch
                checked={isDiscoverable}
                onChange={setIsDiscoverable}
                ariaLabel="Discoverable by shared interests"
                width={52}
                height={28}
                radius={14}
              />
            </div>
            <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[var(--bg-elevated)]/60 border border-[var(--border-hairline)]">
              <div>
                <p className="text-[14px] font-medium text-[var(--ink-primary)]">Email digest</p>
                <p className="text-[13px] text-[var(--ink-muted)]">
                  Receive a calm daily summary of replies.
                </p>
              </div>
              <SquishSwitch
                checked={emailDigest}
                onChange={setEmailDigest}
                ariaLabel="Email digest"
                width={52}
                height={28}
                radius={14}
              />
            </div>
            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? 'Saving changes...' : 'Save all changes'}
              </Button>
            </div>
          </Card>
        </div>
      </form>

      <div id="security">
        <Card className="p-6 flex flex-col gap-4">
          <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
            Change password
          </h2>
          <form onSubmit={handlePasswordChange} className="flex flex-wrap gap-3">
            <input
              type="password"
              minLength={8}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="editorial-input flex-1 min-w-0 w-full sm:min-w-[220px] px-3.5 py-2 text-[14px]"
            />
            <Button type="submit" variant="secondary" size="sm">
              Update password
            </Button>
          </form>
        </Card>
      </div>

      <Card className="p-6 flex flex-col gap-4">
        <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
          Blocked users
        </h2>
        {blockedList.length === 0 ? (
          <p className="text-[14px] text-[var(--ink-muted)]">No blocked users.</p>
        ) : (
          blockedList.map((entry) => (
            <div
              key={entry.blocked_id}
              className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
            >
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={entry.blocked_profile?.avatar_url}
                  name={entry.blocked_profile?.full_name ?? 'Member'}
                  size="sm"
                />
                <div>
                  <p className="text-[14px] font-medium text-[var(--ink-primary)]">
                    {entry.blocked_profile?.full_name}
                  </p>
                  <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                    @{entry.blocked_profile?.username}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => unblockMutation.mutate(entry.blocked_id)}
              >
                Unblock
              </Button>
            </div>
          ))
        )}
      </Card>

      <Card className="p-6 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
            Safety review & appeals
          </h2>
          {typeof profile?.violation_count === 'number' && profile.violation_count > 0 && (
            <Badge variant="error">{profile.violation_count} policy flag(s)</Badge>
          )}
        </div>
        {myMediaSubmissions.length === 0 && myAppeals.length === 0 ? (
          <p className="text-[13px] text-[var(--ink-muted)]">
            No held or rejected uploads on your account.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {myMediaSubmissions.slice(0, 5).map((sub) => (
              <div
                key={sub.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 text-[13px]"
              >
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-medium text-[var(--ink-primary)] capitalize">
                    {sub.purpose.replace('_', ' ')} ({sub.media_type})
                  </span>
                  <span className="text-[12px] text-[var(--ink-muted)] truncate">
                    {sub.moderation_reason || 'Safety screening recorded.'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      sub.moderation_status === 'approved'
                        ? 'success'
                        : sub.moderation_status === 'quarantined' || sub.moderation_status === 'pending'
                        ? 'muted'
                        : 'error'
                    }
                  >
                    {sub.moderation_status}
                  </Badge>
                  {(sub.moderation_status === 'rejected' || sub.moderation_status === 'quarantined') && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setAppealTarget({
                          type: 'media',
                          id: sub.id,
                          reason: sub.moderation_reason || 'Upload flagged by automated moderation.',
                        })
                      }
                    >
                      Appeal
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {myAppeals.slice(0, 3).map((ap) => (
              <div
                key={ap.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)]/60 border border-[var(--border-hairline)] px-3 py-2 text-[12px]"
              >
                <span className="text-[var(--ink-secondary)] truncate">
                  Appeal ({ap.target_type}): {ap.appeal_message}
                </span>
                <Badge variant={ap.status === 'approved' ? 'success' : ap.status === 'denied' ? 'error' : 'muted'}>
                  {ap.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      {appealTarget && (
        <AppealModal
          open={Boolean(appealTarget)}
          onClose={() => setAppealTarget(null)}
          targetType={appealTarget.type}
          targetId={appealTarget.id}
          originalReason={appealTarget.reason}
          onSubmitted={() => queryClient.invalidateQueries({ queryKey: ['my-appeals', user?.id] })}
        />
      )}

      <Card className="p-6 border-red-500/30 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-[17px] font-semibold text-red-500">
            Account deletion request
          </h2>
          <p className="text-[13px] text-[var(--ink-muted)]">
            Request account deactivation and deletion review.
          </p>
        </div>
        <Button variant="danger" size="sm" onClick={() => setDeleteConfirmOpen(true)}>
          Request deletion
        </Button>
      </Card>

      <Modal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Confirm account deletion request?"
        subtitle="Your profile will be hidden from discovery and queued for deletion."
      >
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" size="sm" onClick={() => setDeleteConfirmOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              if (!user) return;
              await updateProfile(user.id, { account_status: 'deactivation_requested' });
              setDeleteConfirmOpen(false);
              await signOut();
              navigate('/');
            }}
          >
            Confirm request
          </Button>
        </div>
      </Modal>

      {user && (
        <OpenAlexTopicModal
          open={customTopicOpen}
          onClose={() => setCustomTopicOpen(false)}
          userId={user.id}
          onAdded={(created) =>
            setSelectedInterestIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]))
          }
        />
      )}
    </AppShell>
  );
}
