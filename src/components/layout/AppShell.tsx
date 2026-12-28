import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Comment01Icon,
  Compass01Icon,
  Message01Icon,
  Notification01Icon,
  Settings01Icon,
  UserGroupIcon,
  UserSearch01Icon,
} from '@hugeicons/core-free-icons';
import { Bell, Search } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useNotificationPopup } from '../../contexts/NotificationPopupContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useRealtimeSubscriptions } from '../../hooks/useRealtime';
import { listNotifications } from '../../services/notification.service';
import {
  formatConnectionError,
  getConnectionRelation,
  getPeopleRecommendations,
  listConnections,
  respondConnectionRequest,
  sendConnectionRequest,
} from '../../services/people.service';
import { listCommunities } from '../../services/community.service';
import { Badge, Button, Card, UserAvatar } from '../ui/primitives';
import { BrandLogo } from '../ui/BrandLogo';
import FluxLines from '../ui/FluxLines';
import { ThemeToggle } from '../ui/ThemeToggle';
import { AIBotAvatar } from '../ai/AIBotAvatar';
import { AIBotDockWidget } from '../ai/AIBotDockWidget';
import Dock, { DockItemData } from '../ui/Dock';
import CardNav, { CardNavItem, CardNavRouterLink } from '../ui/CardNav';

interface AppShellProps {
  rightSidebarExtras?: React.ReactNode;
  activeDiscussionId?: string;
  activeConversationId?: string;
  children: React.ReactNode;
}

export function AppShell({
  rightSidebarExtras,
  activeDiscussionId,
  activeConversationId,
  children,
}: AppShellProps) {
  const { profile, user, isConfigured } = useAuth();
  const { pushPopup } = useNotificationPopup();
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const prefersReduced = useReducedMotion();
  const [headerQuery, setHeaderQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsCompactViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      if (searchInputRef.current && searchInputRef.current.offsetParent !== null) {
        searchInputRef.current.focus();
      } else {
        navigate('/search');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  useRealtimeSubscriptions(user?.id, activeDiscussionId, activeConversationId);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => listNotifications(user!.id),
    enabled: Boolean(user?.id && isConfigured),
  });

  const { data: recommendedPeople = [] } = useQuery({
    queryKey: ['people-recommendations', user?.id],
    queryFn: () => getPeopleRecommendations(user!.id, 8),
    enabled: Boolean(user?.id && isConfigured),
  });

  const { data: connections = [] } = useQuery({
    queryKey: ['connections', user?.id],
    queryFn: () => listConnections(user!.id),
    enabled: Boolean(user?.id && isConfigured),
  });

  const { data: communities = [] } = useQuery({
    queryKey: ['communities', user?.id],
    queryFn: () => listCommunities(user?.id),
    enabled: Boolean(isConfigured),
  });

  const [pendingPeerId, setPendingPeerId] = useState<string | null>(null);
  const [sidebarConnectError, setSidebarConnectError] = useState<string | null>(null);

  const connectMutation = useMutation({
    mutationFn: (targetId: string) => sendConnectionRequest(user!.id, targetId),
    onMutate: (targetId) => {
      setPendingPeerId(targetId);
      setSidebarConnectError(null);
    },
    onSuccess: (connection) => {
      queryClient.invalidateQueries({ queryKey: ['connections', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['people-recommendations', user?.id] });
      pushPopup({
        label: connection.status === 'accepted' ? 'CONNECTED' : 'CONNECTION',
        title:
          connection.status === 'accepted'
            ? 'You are now connected!'
            : 'Connection request sent',
        linkPath: connection.status === 'accepted' ? '/people?tab=connected' : '/people?tab=requests',
        tone: 'success',
      });
    },
    onError: (err) => {
      setSidebarConnectError(formatConnectionError(err));
    },
    onSettled: () => {
      setPendingPeerId(null);
    },
  });

  const acceptSidebarMutation = useMutation({
    mutationFn: ({ connectionId }: { connectionId: string; peerId: string }) =>
      respondConnectionRequest(connectionId, 'accepted'),
    onMutate: ({ peerId }) => {
      setPendingPeerId(peerId);
      setSidebarConnectError(null);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connections', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
      pushPopup({
        label: 'CONNECTED',
        title: 'Connection request accepted',
        linkPath: '/people?tab=connected',
        tone: 'success',
      });
    },
    onError: (err) => {
      setSidebarConnectError(formatConnectionError(err));
    },
    onSettled: () => {
      setPendingPeerId(null);
    },
  });

  const suggestedPeers = recommendedPeople
    .filter((person) => getConnectionRelation(connections, user?.id, person.id).state !== 'accepted')
    .slice(0, 3);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const isStaff = profile?.role === 'admin' || profile?.role === 'moderator';
  const profileUrl = profile?.username ? `/profile/${profile.username}` : '/settings';

  const dockItems = useMemo<DockItemData[]>(() => {
    const glyph = (icon: typeof Compass01Icon) => (
      <HugeiconsIcon icon={icon} size="1em" strokeWidth={1.85} />
    );

    return [
      {
        icon: glyph(Compass01Icon),
        label: 'Discover',
        active: pathname === '/discover',
        onClick: () => navigate('/discover'),
        menu: [
          { label: 'Open Discover', onClick: () => navigate('/discover') },
          { label: 'Search Network', shortcut: '/', onClick: () => navigate('/search') },
        ],
      },
      {
        icon: glyph(UserGroupIcon),
        label: 'Communities',
        active: pathname.startsWith('/communities'),
        onClick: () => navigate('/communities'),
      },
      {
        icon: glyph(Comment01Icon),
        label: 'Discussions',
        active: pathname.startsWith('/discussions'),
        onClick: () => navigate('/discussions'),
        menu: [
          { label: 'All Discussions', onClick: () => navigate('/discussions') },
          { label: 'Explore Circles', onClick: () => navigate('/communities') },
        ],
      },
      {
        icon: glyph(Message01Icon),
        label: 'Messages',
        active: pathname.startsWith('/messages'),
        onClick: () => navigate('/messages'),
        menu: [
          { label: 'Open Messages', onClick: () => navigate('/messages') },
          { label: 'Connected Peers', onClick: () => navigate('/people?tab=connected') },
        ],
      },
      {
        icon: glyph(UserSearch01Icon),
        label: 'People',
        active: pathname.startsWith('/people'),
        onClick: () => navigate('/people'),
        menu: [
          { label: 'Recommended', onClick: () => navigate('/people') },
          { label: 'Requests', onClick: () => navigate('/people?tab=requests') },
          { label: 'Connections', onClick: () => navigate('/people?tab=connected') },
        ],
      },
      ...(isCompactViewport ? [] : [{ separator: true }]),
      {
        icon: (
          <AIBotAvatar
            emotion="happy"
            size="xs"
            animated={false}
            className="w-[74%] h-[74%] rounded-lg border-0 bg-transparent shadow-none"
          />
        ),
        label: 'oneUPONzero AI',
        active: pathname.startsWith('/messages'),
        onClick: () => navigate('/messages'),
        menu: [
          { label: 'Open AI Chat', onClick: () => navigate('/messages') },
          { label: 'Find Peers to Chat', onClick: () => navigate('/people?tab=connected') },
        ],
      },
      {
        icon: glyph(Notification01Icon),
        label: 'Notifications',
        active: pathname === '/notifications',
        badge: unreadCount > 0 ? unreadCount : undefined,
        onClick: () => navigate('/notifications'),
      },
      {
        icon: glyph(Settings01Icon),
        label: 'Settings',
        active: pathname === '/settings' || pathname.startsWith('/profile'),
        onClick: () => navigate('/settings'),
        menu: [
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'My Profile', onClick: () => navigate(profileUrl) },
          ...(isStaff ? [{ label: 'Moderation', onClick: () => navigate('/admin') }] : []),
          { separator: true },
          {
            label: 'Dark Mode',
            checked: !isLight,
            onClick: toggleTheme,
          },
        ],
      },
    ];
  }, [isCompactViewport, isLight, isStaff, navigate, pathname, profileUrl, toggleTheme, unreadCount]);

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setNavOpen(false);
    const trimmed = headerQuery.trim();
    if (trimmed) {
      navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/search');
    }
  };

  const cardNavItems = useMemo<CardNavItem[]>(() => {
    return [
      {
        label: 'Explore',
        description: 'Circles, discussions, and ideas across the network.',
        links: [
          { label: 'Discover feed', href: '/discover' },
          { label: 'Communities', href: '/communities' },
          { label: 'Discussions', href: '/discussions' },
          { label: 'Search network', href: '/search' },
        ],
      },
      {
        label: 'Connect & AI',
        description: 'Private 1-on-1 chats with peers and oneUPONzero AI.',
        links: [
          { label: 'Messages', href: '/messages' },
          { label: 'People & matches', href: '/people' },
          {
            label: unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications',
            href: '/notifications',
          },
        ],
      },
      {
        label: profile?.full_name ? profile.full_name.split(' ')[0] : 'Workspace',
        description: profile?.username
          ? `@${profile.username} • Profile & appearance controls`
          : 'Profile, appearance, and account controls.',
        links: [
          { label: 'My profile', href: profileUrl },
          { label: 'Settings', href: '/settings' },
          {
            label: isLight ? 'Switch to dark mode' : 'Switch to light mode',
            onClick: toggleTheme,
          },
          ...(isStaff ? [{ label: 'Moderation', href: '/admin' }] : []),
        ],
      },
    ];
  }, [isLight, isStaff, profile?.full_name, profile?.username, profileUrl, toggleTheme, unreadCount]);

  return (
    <div className="min-h-dvh flex flex-col pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] sm:pb-24 observatory-backdrop text-[var(--ink-primary)] relative overflow-x-hidden">
      {/* Subtle Reactive Ambient FluxLines Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
        <FluxLines
          colors={isLight ? ['#DC2626', '#E11D48', '#991B1B'] : ['#FB7185', '#EF4444', '#B91C1C']}
          lightMode={isLight}
          glow={isLight ? 1.15 : 1.4}
          rimWidth={0.18}
          lineWidth={0.85}
          shimmer={1.7}
          speed={0.28}
          scale={2.2}
          opacity={isLight ? 0.14 : 0.22}
          flowDirection="down"
          paused
          intro={false}
          clickSwirl={false}
          mouseInteraction={false}
          dpr={isCompactViewport ? 0.65 : 0.9}
        />
      </div>

      {/* Top Floating CardNav Header with all existing search, theme, notifications & profile actions */}
      <header className="sticky top-0 z-30 pt-2.5 sm:pt-3 px-3 sm:px-4 lg:px-6 pointer-events-none">
        <div className="pointer-events-auto">
          <CardNav
            open={navOpen}
            onOpenChange={setNavOpen}
            logo={
              <span className="inline-flex items-center gap-2">
                <BrandLogo size="sm" />
                <span className="hidden min-[430px]:inline font-display font-semibold text-[15px] sm:text-[16px] tracking-tight text-[var(--ink-primary)]">
                  oneUPONzero
                </span>
              </span>
            }
            logoAlt="oneUPONzero Discover"
            logoHref="/discover"
            items={cardNavItems}
            cta={{ label: 'Discuss', href: '/discussions' }}
            leftSlot={
              <form onSubmit={handleHeaderSearch} className="hidden lg:flex flex-1 max-w-[290px]">
                <label className="relative w-full flex items-center">
                  <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={headerQuery}
                    onChange={(e) => setHeaderQuery(e.target.value)}
                    placeholder="Search people, circles..."
                    className="editorial-input pl-8 pr-8 py-1.5 text-[12.5px] rounded-xl"
                  />
                  <span className="pointer-events-none absolute right-2.5 font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--ink-muted)]">
                    /
                  </span>
                </label>
              </form>
            }
            rightSlot={
              <div className="flex items-center gap-1.5 shrink-0">
                <ThemeToggle compact />

                <button
                  type="button"
                  aria-label="Global search"
                  onClick={() => navigate('/search')}
                  className="lg:hidden inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <Search className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  aria-label="Notifications"
                  onClick={() => navigate('/notifications')}
                  className="relative inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 px-1 min-w-[16px] h-[16px] rounded-full bg-gradient-to-r from-[#DC2626] to-[#E11D48] dark:from-[#EF4444] dark:to-[#E11D48] text-white keep-white font-mono text-[9.5px] font-semibold flex items-center justify-center tabular-nums shadow-sm">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {profile && (
                  <Link
                    to={profileUrl}
                    aria-label="Open profile"
                    className="inline-flex items-center gap-1.5 rounded-full pl-0.5 pr-0.5 xl:pr-2 py-0.5 border border-transparent hover:border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] transition-colors"
                  >
                    <UserAvatar src={profile.avatar_url} name={profile.full_name} size="sm" />
                    <span className="hidden xl:inline text-[12.5px] font-medium text-[var(--ink-primary)] max-w-[90px] truncate">
                      {profile.full_name.split(' ')[0]}
                    </span>
                  </Link>
                )}
              </div>
            }
            drawerHeader={
              <form onSubmit={handleHeaderSearch} className="lg:hidden">
                <label className="relative w-full flex items-center">
                  <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 pointer-events-none" />
                  <input
                    type="search"
                    value={headerQuery}
                    onChange={(e) => setHeaderQuery(e.target.value)}
                    placeholder="Search people, circles, threads, or topics..."
                    tabIndex={navOpen ? undefined : -1}
                    className="editorial-input pl-10 pr-4 py-2 text-[13.5px]"
                  />
                </label>
              </form>
            }
            theme={isLight ? 'light' : 'dark'}
            surface="glass"
            cardEffect="rise"
            accentColor={isLight ? '#dc2626' : '#ef4444'}
            maxWidth={1360}
            cardHeight={164}
            linkComponent={CardNavRouterLink}
          />
        </div>
      </header>

      {/* 2-Column Prismatic Observatory Workspace */}
      <div className="relative z-10 flex-1 w-full max-w-[1400px] mx-auto grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_288px] lg:grid-cols-[minmax(0,1fr)_300px] gap-4 sm:gap-6 px-3 sm:px-4 lg:px-6 pt-2">
        <main className="py-4 sm:py-6 flex flex-col gap-4 sm:gap-6 min-w-0">
          {prefersReduced ? (
            children
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col gap-4 sm:gap-6"
            >
              {children}
            </motion.div>
          )}
        </main>

        <aside className="hidden md:flex sticky top-20 h-[calc(100vh-5rem)] py-6 flex-col gap-4 overflow-y-auto">
          {rightSidebarExtras}

          <Card className="p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
                Suggested peers
              </h2>
              <Link
                to="/people"
                className="text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors"
              >
                See all →
              </Link>
            </div>
            {sidebarConnectError && (
              <p className="text-[12px] text-red-500 bg-red-500/10 border border-red-500/25 rounded-lg px-2.5 py-1.5">
                {sidebarConnectError}
              </p>
            )}
            {suggestedPeers.length === 0 ? (
              <p className="text-[13px] text-[var(--ink-muted)]">
                {recommendedPeople.length === 0
                  ? 'Add interests in Settings to unlock peer recommendations.'
                  : 'Connected with your top matches.'}
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {suggestedPeers.map((person) => {
                  const relation = getConnectionRelation(connections, user?.id, person.id);
                  const isBusy = pendingPeerId === person.id;
                  return (
                    <div
                      key={person.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                    >
                      <Link
                        to={`/profile/${person.username}`}
                        className="flex items-center gap-2.5 min-w-0 group"
                      >
                        <UserAvatar src={person.avatar_url} name={person.full_name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)] truncate transition-colors">
                            {person.full_name}
                          </p>
                          <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                            <span className="text-[var(--accent)] font-semibold tabular-nums">
                              {person.match_percentage}%
                            </span>{' '}
                            • {person.shared_interests_count} shared
                          </p>
                        </div>
                      </Link>
                      {relation.state === 'incoming_pending' && relation.row ? (
                        <Button
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            acceptSidebarMutation.mutate({
                              connectionId: relation.row!.id,
                              peerId: person.id,
                            })
                          }
                          className="px-2.5 py-1 text-[11px] shrink-0"
                        >
                          {isBusy ? 'Saving...' : 'Accept'}
                        </Button>
                      ) : relation.state === 'outgoing_pending' ? (
                        <Badge variant="muted">Pending</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => connectMutation.mutate(person.id)}
                          className="px-2.5 py-1 text-[11px] shrink-0"
                        >
                          {isBusy ? '...' : 'Connect'}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
                Active circles
              </h2>
              <Link
                to="/communities"
                className="text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors"
              >
                Explore →
              </Link>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {communities.slice(0, 5).map((c) => (
                <Link
                  key={c.id}
                  to={`/communities/${c.id}`}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 group"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-gradient-to-r from-[#FB7185] to-[#DC2626] shrink-0" />
                    <span className="text-[13px] text-[var(--ink-secondary)] group-hover:text-[var(--accent)] truncate transition-colors">
                      {c.name}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums shrink-0">
                    {c.member_count}
                  </span>
                </Link>
              ))}
            </div>
          </Card>
        </aside>
      </div>

      {/* Interactive macOS-style Navigation Dock */}
      <Dock
        items={dockItems}
        position="bottom"
        theme={isLight ? 'light' : 'dark'}
        baseItemSize={isCompactViewport ? 40 : 46}
        magnification={isCompactViewport ? 44 : 64}
        distance={isCompactViewport ? 120 : 200}
        panelHeight={isCompactViewport ? 50 : 62}
        gap={isCompactViewport ? 4 : 8}
        roundness={0.55}
        showLabels={!isCompactViewport}
        badgeColor={isLight ? '#dc2626' : '#ef4444'}
        accentColor={isLight ? '#dc2626' : '#ef4444'}
        style={{ position: 'fixed', zIndex: 40 }}
      />

      <AIBotDockWidget />
    </div>
  );
}
