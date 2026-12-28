import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Plus, Search, Sparkles, Upload } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { PreferredLanguage } from '../../types/database';
import {
  listAllInterests,
  updateProfile,
  updateUserInterestsAndLanguages,
  uploadAvatar,
} from '../../services/profile.service';
import { joinCommunity, listCommunities } from '../../services/community.service';
import {
  formatConnectionError,
  getConnectionRelation,
  getPeopleRecommendations,
  listConnections,
  sendConnectionRequest,
} from '../../services/people.service';
import { Badge, Button, Card, FilterChip, UserAvatar } from '../../components/ui/primitives';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { LanguagePicker } from '../../components/ui/LanguagePicker';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { OpenAlexTopicModal } from '../../components/interests/OpenAlexTopicModal';
import { ModerationOutcomeError, stageLabel, UploadStage } from '../../lib/mediaModeration';
import { ModerationFeedbackBanner } from '../../components/moderation/ModerationModals';

const inputCls = 'editorial-input px-3.5 py-2.5 text-[14px]';

const STEP_LABELS = ['Profile', 'Interests', 'Spark', 'Languages', 'Ready'];

export function OnboardingPage() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [stateName, setStateName] = useState(profile?.state ?? '');
  const [country, setCountry] = useState(profile?.country ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url ?? null);

  const [selectedInterestIds, setSelectedInterestIds] = useState<string[]>(
    profile?.interests?.map((i) => i.id) ?? []
  );
  const [interestSearch, setInterestSearch] = useState('');
  const [customModalOpen, setCustomModalOpen] = useState(false);

  const [conversationTopics, setConversationTopics] = useState(profile?.conversation_topics ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [languages, setLanguages] = useState<PreferredLanguage[]>(
    profile?.languages && profile.languages.length > 0 ? profile.languages : ['English']
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modError, setModError] = useState<ModerationOutcomeError | null>(null);
  const [avatarStage, setAvatarStage] = useState<UploadStage>('idle');
  const [saving, setSaving] = useState(false);

  const { data: interests = [] } = useQuery({
    queryKey: ['interests'],
    queryFn: listAllInterests,
  });

  const { data: communities = [] } = useQuery({
    queryKey: ['communities', user?.id],
    queryFn: () => listCommunities(user?.id),
    enabled: step === 5,
  });

  const { data: recommendations = [] } = useQuery({
    queryKey: ['people-recommendations', user?.id],
    queryFn: () => getPeopleRecommendations(user!.id, 4),
    enabled: step === 5 && Boolean(user?.id),
  });

  const { data: connections = [] } = useQuery({
    queryKey: ['connections', user?.id],
    queryFn: () => listConnections(user!.id),
    enabled: step === 5 && Boolean(user?.id),
  });

  const [pendingConnectId, setPendingConnectId] = useState<string | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);

  const joinMutation = useMutation({
    mutationFn: (communityId: string) => joinCommunity(communityId, user!.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['communities', user?.id] }),
  });

  const connectMutation = useMutation({
    mutationFn: (targetId: string) => sendConnectionRequest(user!.id, targetId),
    onMutate: (targetId) => {
      setPendingConnectId(targetId);
      setConnectError(null);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connections', user?.id] });
    },
    onError: (err) => {
      setConnectError(formatConnectionError(err));
    },
    onSettled: () => {
      setPendingConnectId(null);
    },
  });

  const groupedInterests = useMemo(() => {
    const q = interestSearch.trim().toLowerCase();
    const groups = new Map<string, typeof interests>();
    for (const item of interests) {
      if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) {
        continue;
      }
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries());
  }, [interests, interestSearch]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    setErrorMsg(null);
    setModError(null);
    try {
      const url = await uploadAvatar(user.id, file, setAvatarStage);
      setAvatarUrl(url);
      await refreshProfile();
      window.setTimeout(() => setAvatarStage('idle'), 1500);
    } catch (err) {
      setAvatarStage('idle');
      if (err instanceof ModerationOutcomeError) {
        setModError(err);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Image upload failed');
      }
    }
  };

  const handleCompleteOnboarding = async () => {
    if (!user) return;
    setErrorMsg(null);
    setModError(null);
    setSaving(true);
    try {
      await updateProfile(user.id, {
        full_name: fullName,
        username: username.toLowerCase(),
        city,
        state: stateName,
        country,
        conversation_topics: conversationTopics,
        bio,
        onboarding_completed: true,
      });
      await updateUserInterestsAndLanguages(user.id, selectedInterestIds, languages);
      await refreshProfile();
      setStep(5);
    } catch (err) {
      if (err instanceof ModerationOutcomeError) {
        setModError(err);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save onboarding preferences');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="relative z-10 min-h-screen observatory-backdrop text-[var(--ink-primary)] flex flex-col">
      {/* Onboarding Glass Header */}
      <header className="sticky top-0 z-30 h-16 border-b border-[var(--border-hairline)] bg-[var(--bg-glass)] backdrop-blur-2xl">
        <div className="max-w-4xl mx-auto h-full px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" />
            <span className="font-display font-semibold text-[16px]">oneUPONzero</span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            {STEP_LABELS.map((label, idx) => {
              const s = idx + 1;
              const active = s === step;
              const done = s < step;
              return (
                <span
                  key={label}
                  className={`px-2.5 py-1 rounded-full font-mono text-[10.5px] transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] font-semibold'
                      : done
                        ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                        : 'text-[var(--ink-muted)]'
                  }`}
                >
                  0{s} {label}
                </span>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            {step === 2 && (
              <Badge variant="primary" className="tabular-nums">
                {selectedInterestIds.length} topics
              </Badge>
            )}
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-3xl w-full mx-auto px-4 lg:px-6 py-8 flex flex-col justify-between gap-6">
        <div className="flex flex-col gap-5">
          {/* Gradient Step Progress Bar */}
          <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((s) => (
              <div
                key={s}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  s <= step
                    ? 'bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]'
                    : 'bg-[var(--border-hairline)]'
                }`}
              />
            ))}
          </div>

          {modError && (
            <ModerationFeedbackBanner error={modError} onClear={() => setModError(null)} />
          )}
          {errorMsg && (
            <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-[13px] text-red-500">
              {errorMsg}
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
            >
              {step === 1 && (
                <Card className="overflow-hidden">
                  <div className="h-[2px] bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]" />
                  <div className="p-6 sm:p-7 flex flex-col gap-5">
                    <div>
                      <span className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
                        Step 01 • Identity
                      </span>
                      <h1 className="font-display text-[24px] font-semibold text-[var(--ink-primary)] mt-1">
                        Tell us who you are
                      </h1>
                      <p className="text-[14px] text-[var(--ink-muted)] mt-1">
                        Your name, handle, and city help nearby curious people connect with you.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 p-4 rounded-2xl bg-[var(--bg-elevated)]/70 border border-[var(--border-hairline)]">
                      <UserAvatar src={avatarUrl} name={fullName || 'oneUPONzero'} size="xl" />
                      <div className="flex flex-col gap-1.5">
                        <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[13px] font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors w-fit">
                          <Upload className="w-4 h-4 text-[var(--accent)]" />
                          <span>Upload profile image</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={handleAvatarChange}
                          />
                        </label>
                        <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                          {avatarStage !== 'idle' ? stageLabel(avatarStage) : 'Optional • JPG, PNG or WebP (moderated before publication)'}
                        </p>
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
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="e.g., Tokyo, London, Mumbai"
                          className={inputCls}
                        />
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="text-[12px] font-medium text-[var(--ink-secondary)]">State / Region</span>
                        <input
                          type="text"
                          value={stateName}
                          onChange={(e) => setStateName(e.target.value)}
                          placeholder="Optional"
                          className={inputCls}
                        />
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Country</span>
                        <input
                          type="text"
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          placeholder="e.g., Japan, UK, India"
                          className={inputCls}
                        />
                      </label>
                    </div>
                  </div>
                </Card>
              )}

              {step === 2 && (
                <Card className="overflow-hidden">
                  <div className="h-[2px] bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]" />
                  <div className="p-6 sm:p-7 flex flex-col gap-5">
                    <div>
                      <span className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
                        Step 02 • Curiosities
                      </span>
                      <h1 className="font-display text-[24px] font-semibold text-[var(--ink-primary)] mt-1">
                        What sparks your curiosity?
                      </h1>
                      <p className="text-[14px] text-[var(--ink-muted)] mt-1">
                        Select multiple topics so we can recommend circles and thoughtful peers.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="relative flex-1 min-w-0 w-full sm:min-w-[220px] flex items-center">
                        <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 pointer-events-none" />
                        <input
                          type="search"
                          value={interestSearch}
                          onChange={(e) => setInterestSearch(e.target.value)}
                          placeholder="Search topics (e.g. Mythology, Quantum Physics, Chess, Anime)..."
                          className="editorial-input pl-10 pr-4 py-2 text-[14px]"
                        />
                      </label>
                      <Button variant="secondary" size="sm" onClick={() => setCustomModalOpen(true)}>
                        <Plus className="w-4 h-4 text-[var(--accent)]" />
                        <span>OpenAlex / Custom topic</span>
                      </Button>
                    </div>

                    <div className="rounded-2xl bg-[var(--bg-elevated)]/55 border border-[var(--border-hairline)] p-4 sm:p-5 flex flex-col gap-5 max-h-[400px] overflow-y-auto">
                      {groupedInterests.map(([category, items]) => (
                        <div key={category} className="flex flex-col gap-2.5">
                          <h2 className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
                            {category}
                          </h2>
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
                  </div>
                </Card>
              )}

              {step === 3 && (
                <Card className="overflow-hidden">
                  <div className="h-[2px] bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]" />
                  <div className="p-6 sm:p-7 flex flex-col gap-5">
                    <div>
                      <span className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
                        Step 03 • Deep Spark
                      </span>
                      <h1 className="font-display text-[24px] font-semibold text-[var(--ink-primary)] mt-1">
                        Introduce your mind, not your resume.
                      </h1>
                      <p className="text-[14px] text-[var(--ink-muted)] mt-1">
                        Share what excites you so like-minded people know how to start a conversation.
                      </p>
                    </div>

                    <label className="flex flex-col gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent)]">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>What can you talk about for hours?</span>
                      </span>
                      <textarea
                        rows={4}
                        value={conversationTopics}
                        onChange={(e) => setConversationTopics(e.target.value)}
                        placeholder="e.g., Orbital mechanics, comparative mythology, cognitive bias, world cinema, and indie game design..."
                        className={inputCls}
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
                        Short personal bio
                      </span>
                      <textarea
                        rows={3}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Tell others a little about your background and current curiosities..."
                        className={inputCls}
                      />
                    </label>
                  </div>
                </Card>
              )}

              {step === 4 && (
                <Card className="overflow-hidden">
                  <div className="h-[2px] bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]" />
                  <div className="p-6 sm:p-7 flex flex-col gap-5">
                    <div>
                      <span className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
                        Step 04 • Languages
                      </span>
                      <h1 className="font-display text-[24px] font-semibold text-[var(--ink-primary)] mt-1">
                        Preferred languages
                      </h1>
                      <p className="text-[14px] text-[var(--ink-muted)] mt-1">
                        Choose any languages you feel comfortable reading and conversing in worldwide.
                      </p>
                    </div>

                    <LanguagePicker languages={languages} onChange={setLanguages} />
                  </div>
                </Card>
              )}

              {step === 5 && (
                <div className="flex flex-col gap-6">
                  <Card className="overflow-hidden">
                    <div className="h-[2px] bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]" />
                    <header className="p-6 sm:p-8 flex flex-col items-center text-center gap-3">
                      <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-500">
                        <CheckCircle2 className="w-6 h-6" />
                      </span>
                      <h1 className="font-display text-[28px] font-semibold text-[var(--ink-primary)]">
                        Welcome to oneUPONzero, {fullName.split(' ')[0] || 'friend'}.
                      </h1>
                      <p className="text-[14.5px] text-[var(--ink-muted)] max-w-xl">
                        Your preferences are saved. Join circles or connect with peers below.
                      </p>
                    </header>
                  </Card>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Card className="p-5 flex flex-col gap-3">
                      <h2 className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                        Recommended communities
                      </h2>
                      {communities.slice(0, 4).map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-[var(--ink-primary)] truncate">
                              {c.name}
                            </p>
                            <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                              {c.category}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant={c.is_member ? 'success' : 'secondary'}
                            onClick={() => joinMutation.mutate(c.id)}
                          >
                            {c.is_member ? 'Joined' : 'Join'}
                          </Button>
                        </div>
                      ))}
                    </Card>

                    <Card className="p-5 flex flex-col gap-3">
                      <h2 className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                        Recommended people
                      </h2>
                      {connectError && <p className="text-[12px] text-red-500">{connectError}</p>}
                      {recommendations.length === 0 ? (
                        <p className="text-[13px] text-[var(--ink-muted)]">
                          More curious peers will appear here as members join.
                        </p>
                      ) : (
                        recommendations.map((p) => {
                          const relation = getConnectionRelation(connections, user?.id, p.id);
                          const isBusy = pendingConnectId === p.id;
                          return (
                            <div
                              key={p.id}
                              className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar src={p.avatar_url} name={p.full_name} size="sm" />
                                <div className="min-w-0">
                                  <p className="text-[13.5px] font-semibold text-[var(--ink-primary)] truncate">
                                    {p.full_name}
                                  </p>
                                  <p className="font-mono text-[11px] text-[var(--accent)]">
                                    {p.match_percentage}% match
                                  </p>
                                </div>
                              </div>
                              {relation.state === 'accepted' ? (
                                <Badge variant="success">Connected</Badge>
                              ) : relation.state === 'outgoing_pending' ? (
                                <Button size="sm" variant="secondary" disabled>
                                  Pending
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={isBusy}
                                  onClick={() => connectMutation.mutate(p.id)}
                                >
                                  {isBusy ? 'Sending...' : 'Connect'}
                                </Button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </Card>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className="flex items-center justify-between pt-4 border-t border-[var(--border-hairline)]">
          {step > 1 && step < 5 ? (
            <Button variant="secondary" onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4)}>
              Back
            </Button>
          ) : (
            <div />
          )}

          {step < 4 && (
            <Button onClick={() => setStep((s) => (s + 1) as 2 | 3 | 4)}>Continue</Button>
          )}
          {step === 4 && (
            <Button disabled={saving} onClick={handleCompleteOnboarding}>
              {saving ? 'Saving...' : 'Save & view matches'}
            </Button>
          )}
          {step === 5 && <Button onClick={() => navigate('/discover')}>Go to Discover</Button>}
        </footer>
      </div>

      {user && (
        <OpenAlexTopicModal
          open={customModalOpen}
          onClose={() => setCustomModalOpen(false)}
          userId={user.id}
          onAdded={(created) =>
            setSelectedInterestIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]))
          }
        />
      )}
    </main>
  );
}
