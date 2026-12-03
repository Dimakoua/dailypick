import { Router } from 'itty-router';
import { getAssetFromKV } from '@cloudflare/kv-asset-handler';
import { CollaborationSession } from '../shared/collaboration.js';
import { IntegrationConfig } from '../shared/integration-config.js';
import { fetchIntegrationData, IntegrationError } from '../shared/integration-clients.js';
import { handleSlackSlashCommand } from '../shared/slack-command.js';
import { BallGameSession } from '../../apps/ballgame/ball-game-session.js';
import { MimicGameSession } from '../../apps/mimic-master/mimic-game-session.js';
import { PlanningPokerSession } from '../../apps/planning-poker/planning-poker-session.js';
import { TwoTruthsAndALieSession } from '../../apps/two-truths-and-a-lie/two-truths-and-a-lie-session.js';
import { PollSession as MoraleThermometerSession } from '../../apps/morale-thermometer/morale-thermometer-do.js';
import { RetroBoardSession } from '../../apps/retro-board/retro-board-do.js';
import { SnowballFightSession } from '../../apps/snowball-fight/snowball-fight-session.js';
import { handleGzipRequest } from './gzip-handler.js';
import manifest from '__STATIC_CONTENT_MANIFEST';

const assetManifest = JSON.parse(manifest);

const router = Router();

// Define specific routes for WebSocket upgrades
router.get('/api/collaboration/websocket', (request, env) => {
    const url = new URL(request.url);
    const id = url.searchParams.get('session_id'); // Get ID from query param

    if (!id) {
      return new Response('Missing session_id query parameter', { status: 400 });
    }

    const durableObjectId = env.COLLABORATION_SESSION.idFromName(id);
    const durableObject = env.COLLABORATION_SESSION.get(durableObjectId);
    return durableObject.fetch(request);
});

router.get('/api/ballgame/websocket', (request, env) => {
    const url = new URL(request.url);
    const id = url.searchParams.get('session_id'); // Get ID from query param

    if (!id) {
      return new Response('Missing session_id query parameter', { status: 400 });
    }

    // THIS IS THE CRITICAL LINE FOR UNIQUE SESSIONS: idFromName(id)
    const durableObjectId = env.BALL_GAME_SESSION.idFromName(id);
    const durableObject = env.BALL_GAME_SESSION.get(durableObjectId);
    return durableObject.fetch(request);
});

router.get('/api/mimic-master/websocket', (request, env) => {
    const url = new URL(request.url);
    const id = url.searchParams.get('session_id');

    if (!id) {
        return new Response('Missing session_id query parameter', { status: 400 });
    }

    const durableObjectId = env.MIMIC_GAME_SESSION.idFromName(id);
    const durableObject = env.MIMIC_GAME_SESSION.get(durableObjectId);
    return durableObject.fetch(request);
});

router.get('/api/planning-poker/websocket', (request, env) => {
    const url = new URL(request.url);
    const id = url.searchParams.get('session_id');

    if (!id) {
        return new Response('Missing session_id query parameter', { status: 400 });
    }

    const durableObjectId = env.PLANNING_POKER_SESSION.idFromName(id);
    const durableObject = env.PLANNING_POKER_SESSION.get(durableObjectId);
    return durableObject.fetch(request);
});

router.get('/api/two-truths-and-a-lie/websocket', (request, env) => {
    const url = new URL(request.url);
    const id = url.searchParams.get('session_id');

    if (!id) {
        return new Response('Missing session_id query parameter', { status: 400 });
    }

    const durableObjectId = env.TWO_TRUTHS_AND_A_LIE_SESSION.idFromName(id);
    const durableObject = env.TWO_TRUTHS_AND_A_LIE_SESSION.get(durableObjectId);
    return durableObject.fetch(request);
});

router.get('/api/morale-thermometer/websocket', (request, env) => {
    const url = new URL(request.url);
    const id = url.searchParams.get('session_id');

    if (!id) {
        return new Response('Missing session_id query parameter', { status: 400 });
    }

    const durableObjectId = env.MORALE_THERMOMETER_SESSION.idFromName(id);
    const durableObject = env.MORALE_THERMOMETER_SESSION.get(durableObjectId);
    return durableObject.fetch(request);
});

router.get('/api/retro-board/websocket', (request, env) => {
    const url = new URL(request.url);
    const id = url.searchParams.get('session_id');

    if (!id) {
        return new Response('Missing session_id query parameter', { status: 400 });
    }

    const durableObjectId = env.RETRO_BOARD_SESSION.idFromName(id);
    const durableObject = env.RETRO_BOARD_SESSION.get(durableObjectId);
    return durableObject.fetch(request);
});

router.get('/api/snowball-fight/websocket', (request, env) => {
    const url = new URL(request.url);
    const id = url.searchParams.get('session_id');

    if (!id) {
        return new Response('Missing session_id query parameter', { status: 400 });
    }

    const durableObjectId = env.SNOWBALL_FIGHT_SESSION.idFromName(id);
    const durableObject = env.SNOWBALL_FIGHT_SESSION.get(durableObjectId);
    return durableObject.fetch(request);
});

const INTERNAL_CONFIG_ORIGIN = 'https://integrations.internal';

const getIntegrationClientId = (request) => {
  const header = request.headers.get('x-integration-client');
  if (!header) {
    return '';
  }
  return header.trim();
};

const forwardIntegrationRequest = (request, env) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,PUT,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Integration-Client',
      },
    });
  }
  const clientId = getIntegrationClientId(request);
  if (!clientId) {
    return new Response(JSON.stringify({ error: 'Missing integration client identifier.' }), {
      status: 400,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }
  const id = env.INTEGRATION_CONFIG.idFromName(clientId);
  const stub = env.INTEGRATION_CONFIG.get(id);
  return stub.fetch(request);
};

const loadIntegrationConfig = async (env, service, clientId) => {
  if (!clientId) {
    throw new IntegrationError('Missing integration client identifier.', 400);
  }
  const id = env.INTEGRATION_CONFIG.idFromName(clientId);
  const stub = env.INTEGRATION_CONFIG.get(id);
  const internalUrl = new URL(`/config/${service}`, INTERNAL_CONFIG_ORIGIN);
  internalUrl.searchParams.set('includeSecrets', '1');
  const response = await stub.fetch(internalUrl.toString(), { method: 'GET' });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to read integration config: ${response.status} ${errorText}`);
  }
  const body = await response.json();
  return body?.config || null;
};

router.post('/api/slack/command', handleSlackSlashCommand);
router.get('/api/integrations/config', forwardIntegrationRequest);
router.put('/api/integrations/config/:service', forwardIntegrationRequest);
router.delete('/api/integrations/config/:service', forwardIntegrationRequest);
router.options('/api/integrations/config', forwardIntegrationRequest);
router.options('/api/integrations/config/:service', forwardIntegrationRequest);

router.post('/api/integrations/:service/pull', async (request, env) => {
  const { service } = request.params;
  if (!service) {
    return new Response(JSON.stringify({ error: 'Service name is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const clientId = getIntegrationClientId(request);
  if (!clientId) {
    return new Response(JSON.stringify({ error: 'Missing integration client identifier.' }), {
      status: 400,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  let payload = {};
  try {
    payload = await request.json();
  } catch {
    payload = {};
  }

  try {
    const config = await loadIntegrationConfig(env, service, clientId);
    const data = await fetchIntegrationData(service, config, payload);
    return new Response(JSON.stringify({ service, data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    if (error instanceof IntegrationError) {
      return new Response(JSON.stringify({ error: error.message, status: error.status }), {
        status: error.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    console.error(`Integration pull failed for ${service}`, error);
    return new Response(JSON.stringify({ error: 'Failed to contact integration service.' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});

// A catch-all for any other API requests that don't match
router.all('/api/*', (request) => {
  return new Response('API route not found.', { status: 404 });
});

const serveBallGame = async (request, env, ctx) => {
    const url = new URL(request.url);
    const sessionId = url.searchParams.get('session_id');

    // Serve the main index.html for the /ballgame path, regardless of query params
    try {
        const options = {
            mapRequestToAsset: req => new Request(new URL('/apps/ballgame/index.html', req.url), req)
        };
        const assetResponse = await getAssetFromKV(
            { request, waitUntil: ctx.waitUntil.bind(ctx) },
            { ...options, ASSET_NAMESPACE: env.__STATIC_CONTENT, ASSET_MANIFEST: assetManifest }
        );
        return assetResponse;
    } catch (e) {
        return new Response('Game Page Not Found (index.html serving error)', { status: 500 });
    }
};

router.get('/apps/ballgame', serveBallGame);
router.get('/ballgame', (request) => {
    const target = new URL('/apps/ballgame/', request.url);
    return Response.redirect(target.toString(), 301);
});

router.get('/apps/choices-spinner/', (request) => {
    return Response.redirect(new URL('/apps/the-wheel-spinner/', request.url).toString(), 301);
});
router.get('/apps/choices-spinner', (request) => {
    return Response.redirect(new URL('/apps/the-wheel-spinner/', request.url).toString(), 301);
});
router.get('/apps/settings', (request) => {
    return Response.redirect(new URL('/apps/brand/', request.url).toString(), 301);
});
router.get('/apps/settings/', (request) => {
    return Response.redirect(new URL('/apps/brand/', request.url).toString(), 301);
});

// Permanent 301 redirects for deleted/crawled zombie URLs to their relevant category hubs
const legacyRedirects = {
    '/blog/why-teams-who-skip-weekly-meeting-prep-waste-3-hours-and-how-daily-pick-instantly-recovers-it/': '/standups/',
    '/blog/this-unicorn-stand-up-trick-dropped-our-escalation-rate-by-62/': '/standups/',
    '/blog/we-turned-backlog-grooming-into-a-daily-game-and-daily-pick-kept-score/': '/agile/',
    '/blog/random-picker-wheel-rituals-for-fair-team-task-rotations/': '/randomizers/',
    '/blog/agile-estimation-conversation-not-numbers/': '/agile/',
    '/blog/conquer-meeting-monotony-fun-ways-to-spice-up-your-team-retrospectives/': '/blog/agile-retrospective-games-complete-guide/',
    '/blog/level-up-your-team-retrospectives-fun-fair-activities-to-boost-engagement/': '/blog/agile-retrospective-games-complete-guide/',
    '/blog/let-the-random-picker-wheel-decide-your-meeting-champion/': '/apps/wheel/',
    '/blog/random-standup-order-rituals/': '/blog/8-best-standup-meeting-ideas/',
    '/blog/spice-up-your-standups-5-fun-ways/': '/blog/8-best-standup-meeting-ideas/',
    '/blog/retro-reboot-fun-fair-and-fast-ideas-to-energize-your-agile-retrospectives/': '/blog/agile-retrospective-games-complete-guide/',
    '/blog/turn-hybrid-all-hands-into-async-wins-with-daily-pick/': '/blog/hybrid-all-hands-playbook-fair-fun-agendas-that-keep-teams-engaged/',
    '/blog/connect-jira-to-daily-pick/': '/blog/connect-jira-trello-github-to-daily-pick/',
    '/blog/connect-trello-to-daily-pick/': '/blog/connect-jira-trello-github-to-daily-pick/',
    '/blog/connect-github-to-daily-pick/': '/blog/connect-jira-trello-github-to-daily-pick/',
    '/blog/psychological-safety-agile-success/': '/blog/agile-retrospective-games-complete-guide/',
    '/blog/stop-pto-coverage-chaos-fair-holiday-planner-with-daily-pick/': '/agile/',
    '/blog/run-lightning-sprint-reviews-that-drive-decisions-with-daily-pick/': '/blog/agile-retrospective-games-complete-guide/',
    '/blog/turn-chaotic-brainstorms-into-decisive-action-with-daily-pick/': '/apps/the-wheel-spinner/',
    '/blog/conquer-decision-fatigue-fun-fair-ways-to-choose-team-projects/': '/apps/the-wheel-spinner/',
    '/blog/modern-agile-tools-capacity-morale/': '/agile/',
    '/Readme/': '/',
    '/README/': '/',
    '/apps/whats-new/': '/',
    '/apps/team-generator/': '/standups/',

    // Consolidated Category Hubs
    '/food/': '/apps/the-wheel-spinner/',
    '/food/city/': '/apps/the-wheel-spinner/',
    '/food/cuisine/': '/apps/the-wheel-spinner/',
    '/games/': '/standups/',
    '/randomizers/': '/apps/the-wheel-spinner/',

    // Consolidated Wheel & Randomizer Clones -> Inline-Editable General Wheel
    '/apps/yes-or-no-wheel/': '/apps/the-wheel-spinner/?preset=yes-no',
    '/apps/random-name-picker/': '/apps/the-wheel-spinner/?preset=names',
    '/apps/classroom-name-roulette/': '/apps/the-wheel-spinner/?preset=classroom',
    '/apps/giveaway-winner-picker/': '/apps/the-wheel-spinner/?preset=giveaway',
    '/apps/raffle-ticket-puller/': '/apps/the-wheel-spinner/?preset=giveaway',
    '/apps/nba-team-wheel/': '/apps/the-wheel-spinner/?preset=nba',
    '/apps/nhl-team-wheel/': '/apps/the-wheel-spinner/?preset=nhl',
    '/apps/baseball-team-wheel/': '/apps/the-wheel-spinner/?preset=mlb',
    '/apps/stream-wheel/': '/apps/the-wheel-spinner/?mode=stream',
    '/apps/coin-flip-dice-roller/': '/apps/the-wheel-spinner/?preset=yes-no',
    '/apps/random-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/random-letter-generator/': '/apps/the-wheel-spinner/',
    '/apps/random-list-shuffler/': '/apps/the-wheel-spinner/',
    '/apps/color-palette-spinner/': '/apps/the-wheel-spinner/',

    // Pruned Off-Topic Consumer, Food, Wellness & Party Apps
    '/apps/what-should-i-eat/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/cook-or-order-in/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-snack-should-i-have/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-drink-should-i-choose/': '/apps/the-wheel-spinner/',
    '/apps/fortune-cookie-generator/': '/apps/the-wheel-spinner/',
    '/apps/pet-name-generator/': '/apps/the-wheel-spinner/',
    '/apps/mini-workout-generator/': '/apps/the-wheel-spinner/',
    '/apps/self-care-wheel/': '/apps/the-wheel-spinner/',
    '/apps/positive-wheel/': '/apps/the-wheel-spinner/',
    '/apps/never-wheel/': '/apps/the-wheel-spinner/',
    '/apps/song-album-wheel/': '/apps/the-wheel-spinner/',
    '/apps/truth-or-dare/': '/standups/',
    '/apps/would-you-rather/': '/standups/',
    '/apps/never-have-i-ever/': '/standups/',
    '/apps/charades-word-generator/': '/standups/',

    // Pruned Programmatic City & Regional Food Wheels -> General Wheel (Dinner Preset)
    '/apps/what-should-i-eat-austin/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-beijing/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-bengaluru/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-berlin/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-chengdu/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-chennai/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-chicago/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-chinese/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-chongqing/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-colombian/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-dubai/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-greek/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-guangzhou/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-indian/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-istanbul/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-italian/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-kolkata/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-la/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-london/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-madrid/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-miami/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-montreal/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-mumbai/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-nepali/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-new-deli/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-new-york/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-quebec-city/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-shanghai/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-sydney/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-tokio/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-toronto/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-ukrainian/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-vancouver/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-yousef-should-eat/': '/apps/the-wheel-spinner/?preset=dinner',

    // Pruned Multilingual Localized Pages -> General Wheel (Dinner Preset)
    '/apps/what-should-i-eat-vancouver/hindi/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-vancouver/mandarin/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-vancouver/french/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-vancouver/spanish/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-vancouver/chinese/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-toronto/punjabi/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-toronto/mandarin/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-toronto/tamil/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-new-york/hindi/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-new-york/mandarin/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-new-york/spanish/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-montreal/french/': '/apps/the-wheel-spinner/?preset=dinner',
    '/apps/what-should-i-eat-quebec-city/french/': '/apps/the-wheel-spinner/?preset=dinner',

    // Pruned Programmatic Lottery Generators -> General Wheel
    '/apps/powerball-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/mega-millions-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/lucky-for-life-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/lotto-649-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/lotto-max-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/daily-grand-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/euromillions-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/uk-national-lottery-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/australian-powerball-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/eurojackpot-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/superenalotto-number-generator/': '/apps/the-wheel-spinner/',
    '/apps/el-gordo-number-generator/': '/apps/the-wheel-spinner/',
    '/lottery/': '/apps/the-wheel-spinner/',
    '/lottery/generators/': '/apps/the-wheel-spinner/',

    // Pruned World Cup Wheels & Thin Question Wheels -> Master Wheel Tool
    '/apps/world-cup-team-wheel/': '/apps/wheel/',
    '/apps/world-cup-host-city-wheel/': '/apps/wheel/',
    '/apps/which-world-cup-team-should-i-support/': '/apps/wheel/',
    '/apps/world-cup-bracket-randomizer/': '/apps/wheel/',
    '/apps/world-cup-match-predictor/': '/apps/wheel/',
    '/apps/world-cup-trivia-challenge/': '/apps/wheel/',
    '/apps/which-world-cup-legend-are-you/': '/apps/wheel/',
    '/apps/world-cup-mascot-wheel/': '/apps/wheel/',
    '/apps/when-should-i-go-to-the-gym/': '/apps/wheel/',
    '/apps/when-should-i-go-on-vacation/': '/apps/wheel/',
    '/apps/what-car-should-i/': '/apps/wheel/',
    '/apps/where-should-i-go-on-vacation/': '/apps/wheel/',
    '/apps/what-should-i-wear/': '/apps/wheel/'
};

for (const [oldPath, targetPath] of Object.entries(legacyRedirects)) {
    router.get(oldPath, (request) => Response.redirect(new URL(targetPath, request.url).toString(), 301));
    // Also catch path without trailing slash
    if (oldPath.endsWith('/')) {
        router.get(oldPath.slice(0, -1), (request) => Response.redirect(new URL(targetPath, request.url).toString(), 301));
    }
}


export default {
    async fetch(request, env, ctx) {
        const requestUrl = new URL(request.url);

        // Enforce HTTPS canonical URLs by redirecting HTTP traffic to HTTPS.
        // Skip redirects in local development environments (e.g. localhost, 127.0.0.1, [::1]).
        const isLocalhost = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'].includes(requestUrl.hostname);
        if (requestUrl.protocol === 'http:' && !isLocalhost) {
            requestUrl.protocol = 'https:';
            return Response.redirect(requestUrl.toString(), 301);
        }

        // Normalize extensionless app/hub paths to trailing-slash canonical URLs (e.g. /apps/ballgame -> /apps/ballgame/)
        if (
            request.method === 'GET' &&
            requestUrl.pathname.length > 1 &&
            !requestUrl.pathname.endsWith('/') &&
            !requestUrl.pathname.startsWith('/api/') &&
            !requestUrl.pathname.includes('.')
        ) {
            requestUrl.pathname += '/';
            return Response.redirect(requestUrl.toString(), 301);
        }

        const response = await router.handle(request, env, ctx);
        if (response && response.status !== 404) { // Added null/undefined check for response
            return response;
        }

        // If the router didn't handle it, proceed with static asset serving.
        try {
            const acceptHeader = request.headers.get('Accept') || '';
            const wantsMarkdown = acceptHeader.toLowerCase().includes('text/markdown');

            // Direct markdown request or content negotiation for root
            if ((requestUrl.pathname === '/' && wantsMarkdown) || requestUrl.pathname === '/index.md') {
                try {
                    const mdRequest = new Request(new URL('/index.md', request.url), request);
                    const assetResponse = await getAssetFromKV(
                        { request: mdRequest, waitUntil: ctx.waitUntil.bind(ctx) },
                        { ASSET_NAMESPACE: env.__STATIC_CONTENT, ASSET_MANIFEST: assetManifest }
                    );
                    if (assetResponse instanceof Response) {
                        const headers = new Headers(assetResponse.headers);
                        headers.set('Content-Type', 'text/markdown; charset=utf-8');
                        headers.set('Vary', 'Accept');
                        return new Response(assetResponse.body, {
                            status: assetResponse.status,
                            statusText: assetResponse.statusText,
                            headers
                        });
                    }
                } catch (e) {
                    // fall through if /index.md not found in static assets
                }
            }

            // Try gzip compression first if client supports it
            const gzipResponse = await handleGzipRequest(request, env, assetManifest);
            if (gzipResponse) {
                if (requestUrl.pathname === '/' || requestUrl.pathname === '/index.html') {
                    const headers = new Headers(gzipResponse.headers);
                    headers.set('Link', '</index.md>; rel="alternate"; type="text/markdown"');
                    headers.append('Vary', 'Accept');
                    return new Response(gzipResponse.body, {
                        status: gzipResponse.status,
                        statusText: gzipResponse.statusText,
                        headers
                    });
                }
                return gzipResponse;
            }

            // Fall back to uncompressed assets
            const options = {
                mapRequestToAsset: req => {
                    const url = new URL(req.url);
                    let path = url.pathname;

                    // Standard asset path mapping
                    if (path === '/') {
                        path = '/index.html';
                    } else if (path.endsWith('/')) {
                        path = path.concat('index.html');
                    } else if (!path.split('/').pop().includes('.')) {
                        // If path doesn't end with a file extension, assume it's a directory and append index.html
                        path = path.concat('/index.html');
                    }
                    return new Request(new URL(path, req.url), req);
                }
            };

            const assetResponse = await getAssetFromKV(
                { request, waitUntil: ctx.waitUntil.bind(ctx) },
                { ...options, ASSET_NAMESPACE: env.__STATIC_CONTENT, ASSET_MANIFEST: assetManifest }
            );

            // Ensure assetResponse is a valid Response object
            if (assetResponse instanceof Response) {
                if (requestUrl.pathname === '/' || requestUrl.pathname === '/index.html') {
                    const headers = new Headers(assetResponse.headers);
                    headers.set('Link', '</index.md>; rel="alternate"; type="text/markdown"');
                    headers.append('Vary', 'Accept');
                    return new Response(assetResponse.body, {
                        status: assetResponse.status,
                        statusText: assetResponse.statusText,
                        headers
                    });
                }
                return assetResponse;
            } else {
                // This case should theoretically not happen if getAssetFromKV is working correctly
                return new Response('Internal Server Error: Asset handler failed', { status: 500 });
            }

        } catch (e) {
            // Attempt to serve 404.html as a fallback
            try {
                const notFoundResponse = await getAssetFromKV(
                    { request: new Request(new URL('/404.html', request.url), request), waitUntil: ctx.waitUntil.bind(ctx) },
                    { ASSET_NAMESPACE: env.__STATIC_CONTENT, ASSET_MANIFEST: assetManifest }
                );

                // Ensure notFoundResponse is a valid Response object
                if (notFoundResponse instanceof Response) {
                    // Return with status 404 even if the 404.html itself came with 200
                    return new Response(notFoundResponse.body, { ...notFoundResponse, status: 404 });
                } else {
                    return new Response('Not Found: Error serving custom 404', { status: 404 });
                }
            } catch (innerError) {
                return new Response('Not Found', { status: 404 });
            }
        }
    },
};

export { CollaborationSession, BallGameSession, MimicGameSession, PlanningPokerSession, TwoTruthsAndALieSession, MoraleThermometerSession, RetroBoardSession, SnowballFightSession, IntegrationConfig };
