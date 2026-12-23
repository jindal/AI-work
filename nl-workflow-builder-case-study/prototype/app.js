{
/* Onboarding workflow builder prototype. The AI behaviour is scripted for the
   new-hire onboarding example, but it reacts to what the admin types and picks. */

const $ = s => document.querySelector(s);
const SPEED = /[?&]fast\b/.test(location.search) ? 0.05 : 1; // used only by automated checks
const app = $('#app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SPARK = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l1.6 4.3 4.4 1.7-4.4 1.7L8 13.5l-1.6-4.3L2 7.5l4.4-1.7z" fill="none" stroke="#6B4BD8" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const TICK = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const EXAMPLE = 'When HR marks a new hire, create their Azure AD account, assign a laptop by department, add them to Slack, and ask the manager to approve software access.';

const LAPTOPS = {
  mbp14: { name: 'MacBook Pro 14', stock: 12 },
  t14: { name: 'ThinkPad T14', stock: 30 },
  e14: { name: 'ThinkPad E14', stock: 18 }
};

/* The four actions Pilot can map to, each backed by Helix or MCP gateway */
const ACTIONS = [
  { id: 'ad', label: 'Create Azure AD account', add: 'create their Azure AD account', re: /azure|entra|active directory|\bad\b|account|e-?mail|mailbox|login|identity|okta|\baws\b|google workspace|g ?suite/i },
  { id: 'laptop', label: 'Assign laptop by department', add: 'assign a laptop by department', re: /laptop|device|machine|computer|macbook|\bmac\b|thinkpad|hardware|equipment/i },
  { id: 'slack', label: 'Add to Slack', add: 'add them to Slack', re: /slack/i },
  { id: 'approve', label: 'Manager approves software access', add: 'ask the manager to approve software access', re: /approv|manager|sign[- ]?off|software|\bapps\b|\btools\b|licen[cs]e/i }
];
/* Account systems Pilot knows about. Only Azure AD is connected through MCP gateway at the start. */
const IDPS = {
  aws: { name: 'AWS', re: /\baws\b|amazon web services|iam identity center/, title: 'Create AWS account', who: 'user firstname.lastname',
    text: 'Creates an AWS IAM Identity Center user named firstname.lastname, adds them to their department’s permission group, and emails them a sign-in invite.',
    scopes: ['create users, only in the “New hires” group', 'add people to groups'], tech: ['AWS permission: identitystore:CreateUser, limited to the New hires group', 'AWS permission: identitystore:CreateGroupMembership'] },
  gws: { name: 'Google Workspace', re: /google workspace|g ?suite|google account|gmail account|\bgoogle\b/, title: 'Create Google Workspace account', who: 'firstname.lastname@acme.com',
    text: 'Creates firstname.lastname@acme.com in Google Workspace, puts them in their department’s organisational unit, and asks them to set a password at first sign-in.',
    scopes: ['create accounts, only in the “New hires” unit', 'add people to groups'], tech: ['Google permission: admin.directory.user, limited to the New hires unit', 'Google permission: admin.directory.group.member'] },
  okta: { name: 'Okta', re: /\bokta\b/, title: 'Create Okta account', who: 'firstname.lastname@acme.com',
    text: 'Creates an Okta user firstname.lastname@acme.com, assigns their department group, and sends them an activation email.',
    scopes: ['create users, only in the “New hires” group', 'add people to groups'], tech: ['Okta permission: okta.users.manage, limited to the New hires group', 'Okta permission: okta.groups.manage'] }
};
const idpName = () => S.ch.idp ? IDPS[S.ch.idp].name : 'Azure AD';
/* Apps with no MCP gateway connection: Pilot offers a service catalog request instead */
const NO_CONN = [['Jira', /jira/], ['GitHub', /github/], ['Zoom', /\bzoom\b/], ['Notion', /notion/], ['Confluence', /confluence/], ['Microsoft Teams', /\bteams\b/], ['Salesforce', /salesforce/], ['Figma', /figma/]];

/* Technical permission names, shown on hover for admins who want them */
const TECH = {
  'create accounts, only in the “New hires” folder': 'Azure AD permission: User.Create, limited to the New hires unit',
  'add people to groups': 'Azure AD permission: GroupMember.Write',
  'invite people': 'Slack permission: users:write',
  'add people to channels': 'Slack permission: channels:manage'
};
Object.values(IDPS).forEach(d => d.scopes.forEach((sc, i) => { TECH[d.name + ':' + sc] = d.tech[i]; }));
const TRIGGER_RE = /new hire|new joiner|joiner|joins|joining|onboard|starter|starts|start date|first day|new employee|new (team )?member|hr\b|hire/i;
const OFFBOARD_RE = /offboard|leaver|leaving|leaves the company|\bexit|last (working )?day|resign|terminat|deprovision|disable (their|the) account|revoke/i;

const fresh = () => ({
  view: 'home',
  prompt: '',
  inc: [],            // action ids included in the draft
  ans: { eng: 'mbp14', sales: 't14', other: 'e14', q2: 'mgrmgr', notify: 'fs_slack', q3: '' },
  log: [],            // audit trail entries {who, what, t}
  lap: '',            // '' = timing assumption unconfirmed, 'ok' = reserve when the form arrives, 'week' = reserve 1 week before joining
  slackScope: false,  // channels:manage granted in MCP gateway
  ch: { cSlack: false, cExpiry: false, reminder: false, jira: false, fix: '', idp: '', off: [] }, // applied edits (jira = app name for a catalog request, idp = account system replacing Azure AD)
  conn: {},           // account systems connected in MCP gateway during the demo
  pending: null,      // proposed edit {cSlack, cExpiry, reminder, jira}
  chat: [],
  tested: false
});
let S = fresh();

/* ---------- helpers ---------- */
function parse(text) {
  const t = text || '', lo = t.toLowerCase();
  const offboard = OFFBOARD_RE.test(t);
  return {
    trigger: TRIGGER_RE.test(t),
    offboard,
    found: offboard ? [] : ACTIONS.filter(a => a.re.test(t)).map(a => a.id),
    idp: Object.keys(IDPS).find(k => IDPS[k].re.test(lo)) || '',
    apps: NO_CONN.filter(([, re]) => re.test(lo)).map(([n]) => n)
  };
}
/* The phrase in the admin's own description that a step came from */
function saidFor(id) {
  const re = id === 'trigger' ? TRIGGER_RE : ACTIONS.find(a => a.id === id)?.re;
  if (!re) return '';
  const seg = S.prompt.split(/[,.;]|\band\b|\balso\b/i).map(x => x.trim()).find(x => re.test(x));
  return seg ? seg.replace(/^(then|and|also)\s+/i, '') : '';
}
const has = id => S.inc.includes(id);
const nowT = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function audit(who, what) { S.log.push({ who, what, t: nowT(), v: S.published ? 'Version 1' : 'Not live yet' }); }

/* Audit trail export: a real CSV made in the page */
let DL = null;
try { window.claude?.use?.('downloads').then(d => { DL = d; if (d && document.querySelector('[data-act=dlAudit]')) render(); }).catch(() => {}); } catch (_) {}
const csvCell = v => { const x = String(v ?? ''); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
function auditRows(src) {
  if (src === 'monitor') return monitorHist();
  return S.log.map(l => ({ ...l, t: 'Today, ' + l.t }));
}
function auditCsv(src) {
  const rows = auditRows(src);
  return ['Time,Who,Action,Version,Workflow', ...rows.map(r => [r.t, r.who, r.what, r.v || '', 'New-hire onboarding'].map(csvCell).join(','))].join('\n') + '\n';
}
function dlButton(src) {
  return DL ? `<button class="btn sm" type="button" data-act="dlAudit" data-src="${src}">Download audit trail (CSV)</button>`
    : `<button class="btn sm" type="button" data-act="copyAudit" data-src="${src}">Copy audit trail as CSV</button>`;
}

function toast(msg) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const el = document.createElement('div');
  el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function modal(html) {
  $('#layer').innerHTML = `<div class="scrim" data-act="closeModalBg"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  const f = $('#layer .modal button, #layer .modal input'); if (f) f.focus();
}
const closeModal = () => { $('#layer').innerHTML = ''; };

/* ---------- the stepper ---------- */
const PHASES = ['Describe', 'Review', 'Test', 'Deploy'];
function phaseOf(v) {
  if (v === 'home') return -1;
  if (['describe', 'thinking', 'clarify', 'updating'].includes(v)) return 0;
  if (['review', 'edit'].includes(v)) return 1;
  if (['test'].includes(v)) return 2;
  if (['deploy', 'published'].includes(v)) return 3;
  return 4;
}
function stepper() {
  const p = phaseOf(S.view);
  return `<div class="stepper" aria-label="Progress">${PHASES.map((n, i) => {
    const cls = i < p ? 'done' : i === p ? 'on' : '';
    return `${i ? '<span class="step-line"></span>' : ''}<span class="step ${cls}"${i === p ? ' aria-current="step"' : ''}><span class="dot">${i < p ? TICK : i + 1}</span>${n}</span>`;
  }).join('')}</div>`;
}

/* ---------- draft model, used by every milestone ---------- */
/* Each step's text is built from the clarify answers and from edits applied by chat.
   `ch` lets a caller preview the draft with a proposed edit applied (for the diff). */
function steps(ch = S.ch) {
  const a = S.ans, out = [], off = ch.off || [];
  const has = id => S.inc.includes(id) && !off.includes(id);
  if (has('ad') && ch.idp) {
    const d = IDPS[ch.idp];
    out.push({ id: 'ad', title: d.title, idp: ch.idp,
      text: d.text + (ch.cExpiry ? ' If employment type is Contractor, the account expires 30 days after the start date.' : ''),
      sys: d.name + ' via MCP gateway', scopes: d.scopes, techKey: d.name, sensitive: true, needsConn: !S.conn[ch.idp] });
  } else if (has('ad')) out.push({
    id: 'ad', title: 'Create Azure AD account',
    text: 'Creates firstname.lastname@acme.com, adds the hire to their department group, and asks them to set a password at first sign-in.' + (ch.cExpiry ? ' If employment type is Contractor, the account expires 30 days after the start date.' : ''),
    sys: 'Azure AD via MCP gateway', scopes: ['create accounts, only in the “New hires” folder', 'add people to groups'], sensitive: true
  });
  if (has('laptop')) {
    const oos = { loaner: 'If none is in stock, raises a purchase request and assigns a loaner.', pauseit: 'If none is in stock, pauses and notifies the IT team.', skip: 'If none is in stock, skips the laptop and continues.', '': 'Out-of-stock handling not chosen yet.' }[a.q3];
    out.push({
      id: 'laptop', title: 'Assign laptop by department',
      text: `Reserves a ${LAPTOPS[a.eng].name} for Engineering, a ${LAPTOPS[a.sales].name} for Sales and a ${LAPTOPS[a.other].name} for everyone else${S.lap === 'week' ? ', one week before the joining date' : ''}. ${oos}`,
      sys: 'Helix Assets', scopes: ['assign laptops', ...(a.q3 === 'loaner' ? ['raise purchase requests'] : [])],
      waiting: !a.q3
    });
  }
  if (has('slack')) out.push({
    id: 'slack', title: 'Add to Slack',
    text: (ch.cSlack ? 'Runs only when employment type is Full-time or Intern. Contractors skip this step. ' : '') + 'Invites the hire to the workspace and adds them to #general and their department channel, such as #team-engineering.',
    sys: 'Slack via MCP gateway', scopes: ['invite people', 'add people to channels']
  });
  if (has('approve')) {
    const fb = ch.fix === 'head' ? 'If the manager is on leave, the manager’s manager decides. If no manager is set, the department head decides and HR is told the field is missing.'
      : ch.fix === 'itlead' ? 'If the manager is on leave, the manager’s manager decides. If no manager is set, the IT lead, Arjun Rao, decides.'
      : { mgrmgr: 'If the manager is on leave or not set, the manager’s manager decides.', itlead: 'If the manager is on leave or not set, the IT lead, Arjun Rao, decides.', pause: `If the manager is on leave or not set, the workflow pauses and notifies you in ${notifyLabel()}.` }[a.q2];
    out.push({
      id: 'approve', title: 'Manager approves software access',
      text: `Asks the hire’s manager to approve the software for their role, for example GitHub and Figma for Engineering. ${fb}`,
      sys: 'Helix approvals', scopes: ['send approval requests']
    });
  }
  if (ch.jira) out.push({
    id: 'jira', title: `Request ${ch.jira} access`,
    text: `Raises a “${ch.jira} access” request from your service catalog for the hire, assigned to the ${ch.jira} admins. ${ch.jira} itself isn’t connected, so a person sets up the access.`,
    sys: 'Helix service catalog', scopes: ['raise service requests']
  });
  if (ch.reminder) out.push({
    id: 'reminder', title: 'Remind the manager on day 1',
    text: 'On the joining date at 9 AM, reminds the manager to meet the hire and lists anything still pending, such as an approval or a loaner laptop.',
    sys: 'Helix notifications', scopes: ['send notifications']
  });
  return out;
}
function attention() {
  const out = [];
  steps().filter(s => s.needsConn).forEach(s => out.push({ tone: 'red', text: `${s.title} can’t run or be tested until ${IDPS[s.idp].name} is connected in MCP gateway.` }));
  if (has('slack') && !S.ch.off.includes('slack') && !S.slackScope) out.push({ tone: 'red', text: 'Add to Slack can’t add people to channels yet. It needs one more Slack permission.' });
  if (has('laptop') && !S.ch.off.includes('laptop') && !S.lap) out.push({ tone: 'amb', text: 'Assign laptop has an assumption about when to reserve the laptop.' });
  return out;
}
const notifyLabel = () => ({ fs_slack: 'Helix and Slack', fs: 'Helix only', fs_mail: 'Helix and email' }[S.ans.notify]);

/* Every step screen ends with the same footer: Back on the left, the next step on the right */
function footer(back, mid, primary) {
  return `<div class="footbar">${back ? `<button class="btn ghost" type="button" data-act="go" data-v="${back[0]}">← ${back[1]}</button>` : ''}<div class="fmid">${mid || ''}</div>${primary || ''}</div>`;
}

/* ---------- M1: describe ---------- */
function vDescribe() {
  return `${stepper()}
  <div><h1>New workflow</h1><p class="mut">Say what should happen. You check every step before anything goes live.</p></div>
  <section class="card col g16 hero">
    <textarea id="prompt" class="prompt" rows="4" aria-label="Describe your workflow" placeholder="When HR marks a new hire, create their accounts and get their laptop ready…">${esc(S.prompt)}</textarea>
    <div id="understood" class="col g8">${understood()}</div>
    <div class="row"><button class="btn ghost" type="button" data-act="example" style="padding-left:0">Try an example</button></div>
    <div id="drafterr"></div>
    <details class="more"><summary>What Pilot can use</summary>
      <div class="col g8 s13" style="margin-top:10px">
        <div class="srcrow"><span>Onboarding form, laptop catalog, assets, departments</span><span class="mut">Helix</span></div>
        <div class="srcrow"><span>Azure AD, Slack</span><span class="row" style="gap:8px"><span class="mut">by ${CONN_BY2}, ${CONN_ON}</span><span class="tag grn">Connected</span></span></div>
        <div class="srcrow"><span>Jira</span><span class="mut">Not connected</span></div>
      </div></details>
  </section>
  ${footer(['home', 'Workflows'], '', '<button class="btn p" type="button" data-act="draft" id="draftBtn">Create workflow</button>').replace('class="footbar"', 'class="footbar" style="max-width:820px"')}`;
}

const UNDERSTOOD = {
  laptop: { text: 'Reserve a laptop based on their department', sys: 'Helix asset inventory', ask: 'Pilot will ask which laptop each department gets, and what to do if none is in stock' },
  slack: { text: 'Invite them to Slack and their team channel', sys: 'Slack, through MCP gateway' },
  approve: { text: 'Ask their manager to approve the software they need', sys: 'Helix approvals', ask: 'Pilot will ask who approves if the manager is away or not set' }
};
function understood() {
  const p = parse(S.prompt);
  if (!S.prompt.trim()) return '';
  const row = (num, text, sys, ask, cls = '') => `<li class="urow ${cls}"><span class="unum">${num}</span><div class="col" style="gap:2px"><span class="utext">${text}</span>${sys ? `<span class="usys">${sys}</span>` : ''}${ask ? `<span class="uask">${ask}</span>` : ''}</div></li>`;
  if (p.offboard) return `<p class="lbl">Pilot understood</p><ol class="ulist">${row('!', 'This sounds like offboarding', '', 'Pilot builds onboarding workflows today. Offboarding, such as disabling accounts and collecting laptops, isn’t available yet. Describe what should happen when someone joins instead.', 'red')}</ol>`;
  const rows = [];
  rows.push(p.trigger ? row('When', 'HR submits the onboarding form with status “New hire”', 'Helix onboarding form')
    : row('When', 'Not clear from your description', '', 'Pilot will start it from the HR onboarding form unless you say otherwise', 'amb'));
  let n = 0;
  ACTIONS.forEach(a => {
    if (!p.found.includes(a.id)) return;
    if (a.id === 'ad') {
      const d = p.idp ? IDPS[p.idp] : null;
      rows.push(d ? row(++n, `Create the new hire’s ${d.name} account`, `${d.name}, through MCP gateway`, `${d.name} isn’t connected yet. Pilot will ask you to connect it before tests can run`)
        : row(++n, 'Create the new hire’s Azure AD account', 'Azure AD, through MCP gateway'));
    } else { const u = UNDERSTOOD[a.id]; rows.push(row(++n, u.text, u.sys, u.ask)); }
  });
  p.apps.forEach(nm => rows.push(row('!', `Set up ${nm}`, '', `${nm} isn’t connected through MCP gateway, so Pilot can’t add this step. After you create the workflow, you can ask Pilot for a ${nm} access request from your service catalog instead`, 'red')));
  const missing = ACTIONS.filter(a => !p.found.includes(a.id));
  if (!p.found.length) {
    const need = p.trigger ? 'Your description says when to start, but not what should happen.' : 'Pilot couldn’t find a trigger or any steps it can run.';
    return `<p class="lbl">Pilot understood</p><ol class="ulist">${rows.join('')}</ol>
      <div class="issue amb col g8" style="align-items:flex-start"><span>${need} New-hire workflows here usually include these steps. Add the ones you want.</span>
        <div class="row" style="gap:8px">${missing.map(a => `<button type="button" class="chip add" data-act="addAction" data-id="${a.id}">+ ${a.label}</button>`).join('')}<button type="button" class="btn sm" data-act="addAll">Add all four</button></div></div>`;
  }
  return `<p class="lbl">Pilot understood</p><ol class="ulist">${rows.join('')}</ol>
    ${missing.length ? `<p class="lbl" style="margin-top:6px">Often part of onboarding</p><div class="row" style="gap:8px">${missing.map(a => `<button type="button" class="chip add" data-act="addAction" data-id="${a.id}">+ ${a.label}</button>`).join('')}</div>` : ''}`;
}

const THINK = [
  'Reading your onboarding form (14 fields)',
  'Matching laptops in your service catalog and Bengaluru stock',
  'Checking which actions MCP gateway allows for Azure AD and Slack',
  'Drafting steps and finding what I can’t work out myself'
];
function vThinking(lines, title) {
  return `${stepper()}
  <div><h1>${title}</h1></div>
  <section class="card think" style="max-width:640px"><ol id="thinkList">${lines.map((l, i) => `<li data-i="${i}"><span class="pend"></span>${l}</li>`).join('')}</ol></section>`;
}
function runThinking(lines, done) {
  const items = [...document.querySelectorAll('#thinkList li')];
  let i = 0;
  const tick = () => {
    if (i > 0) { items[i - 1].classList.add('done'); items[i - 1].firstElementChild.outerHTML = '<span class="ok">✓</span>'; }
    if (i >= items.length) { setTimeout(done, 350 * SPEED); return; }
    items[i].firstElementChild.outerHTML = '<span class="spin"></span>';
    i++; setTimeout(tick, 650 * SPEED);
  };
  tick();
}

/* ---------- M1: clarify ---------- */
function questions() {
  const q = [];
  if (has('laptop')) q.push('q1');
  if (has('approve')) q.push('q2');
  if (has('laptop')) q.push('q3');
  return q;
}
function answered() {
  return questions().filter(q => q === 'q1' ? true : q === 'q2' ? !!S.ans.q2 : !!S.ans.q3).length;
}
function lapSelect(id, val) {
  return `<select id="${id}" data-ans="${id}">${Object.entries(LAPTOPS).map(([k, l]) => `<option value="${k}"${k === val ? ' selected' : ''}>${l.name} (${l.stock} in stock)</option>`).join('')}</select>`;
}
function vClarify() {
  const qs = questions(), a = S.ans;
  let n = 0;
  const q1 = qs.includes('q1') ? `<div role="group" class="card qbox"><p class="qh">${++n}. Which laptop should each department get?</p>
      <div class="grid2"><label for="eng">Engineering</label>${lapSelect('eng', a.eng)}<label for="sales">Sales</label>${lapSelect('sales', a.sales)}<label for="other">All other departments</label>${lapSelect('other', a.other)}</div></div>` : '';
  const q2 = qs.includes('q2') ? `<div role="group" class="card qbox"><p class="qh">${++n}. If the manager is on leave or not set, who approves software access?</p>
      <label class="opt"><input type="radio" name="q2" value="mgrmgr" data-ans="q2"${a.q2 === 'mgrmgr' ? ' checked' : ''}>The manager’s manager <span class="chip pur">Suggested</span></label>
      <label class="opt"><input type="radio" name="q2" value="itlead" data-ans="q2"${a.q2 === 'itlead' ? ' checked' : ''}>The IT lead, Arjun Rao</label>
      <div class="row" style="gap:8px;min-height:32px"><label class="opt"><input type="radio" name="q2" value="pause" data-ans="q2"${a.q2 === 'pause' ? ' checked' : ''}>Pause the workflow and notify me in</label>
        <select id="notify" data-ans="notify" aria-label="Where to notify you"${a.q2 === 'pause' ? '' : ' disabled'} style="font-size:13px;min-height:32px">
          <option value="fs_slack"${a.notify === 'fs_slack' ? ' selected' : ''}>Helix and Slack</option>
          <option value="fs"${a.notify === 'fs' ? ' selected' : ''}>Helix only</option>
          <option value="fs_mail"${a.notify === 'fs_mail' ? ' selected' : ''}>Helix and email</option></select></div>
      <p class="s13 mut" id="notifyHint"${a.q2 === 'pause' ? '' : ' hidden'}>Helix always gets the alert and a task in your queue, so a missed chat message never loses the run.</p></div>` : '';
  const q3 = qs.includes('q3') ? `<div role="group" class="card qbox${a.q3 ? '' : ' need'}" id="q3box"><p class="qh">${++n}. What should happen if the laptop is out of stock?</p>
      <label class="opt"><input type="radio" name="q3" value="loaner" data-ans="q3"${a.q3 === 'loaner' ? ' checked' : ''}>Raise a purchase request and assign a loaner <span class="chip pur">Suggested</span></label>
      <label class="opt"><input type="radio" name="q3" value="pauseit" data-ans="q3"${a.q3 === 'pauseit' ? ' checked' : ''}>Pause and notify the IT team</label>
      <label class="opt"><input type="radio" name="q3" value="skip" data-ans="q3"${a.q3 === 'skip' ? ' checked' : ''}>Skip the laptop and continue</label></div>` : '';
  return `${stepper()}
  <div><h1>A few questions</h1><p class="mut">Pilot couldn’t find these in your setup. Each has a suggested answer.</p></div>
  <div class="cols">
    <section class="c-main col g14">
      <div class="bubble-me">${esc(S.prompt)}</div>
      <div class="pilot"><span class="pilot-av">${SPARK}</span>
        <div class="col g12" style="flex:1">
          <p style="margin-top:4px"><strong>Pilot</strong> · I have ${S.inc.length} steps. I need ${qs.length} answer${qs.length > 1 ? 's' : ''} to finish.</p>
          ${q1}${q2}${q3}
        </div>
      </div>
    </section>
    <aside class="card c-side col g12" style="padding:20px" id="draftAside"></aside>
  </div>
  ${footer(['describe', 'Describe'], '<button class="btn ghost" type="button" data-act="useSuggestions">Use suggestions</button><span class="s13 mut" id="ansCount"></span>', '<button class="btn p" type="button" data-act="updateDraft" id="updBtn">Update steps</button>')}`;
}
function clarifyLive(flashId) {
  const qs = questions(), n = answered(), done = n === qs.length;
  $('#ansCount').textContent = done ? `All ${qs.length} answered` : `${n} of ${qs.length} answered`;
  $('#updBtn').disabled = !done;
  const box = $('#q3box'); if (box) box.classList.toggle('need', !S.ans.q3);
  const nt = $('#notify'); if (nt) { nt.disabled = S.ans.q2 !== 'pause'; $('#notifyHint').hidden = S.ans.q2 !== 'pause'; }
  const st = steps();
  $('#draftAside').innerHTML = `<div class="row" style="justify-content:space-between"><h2>Steps so far</h2></div>
    <div class="col g8">
      <div class="dstep trig">When HR submits a new hire</div>
      ${st.map((s, i) => `<div class="dstep${s.waiting ? ' wait' : ''}" data-sid="${s.id}"><div class="row" style="justify-content:space-between;gap:8px"><span style="font-weight:600">${i + 1}. ${s.title}</span>${s.waiting ? '<span class="wait-t">Needs an answer</span>' : ''}</div></div>`).join('')}
    </div>
    <p class="lbl" style="margin-top:6px">Pilot assumed</p>
    <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--ink2);display:flex;flex-direction:column;gap:6px">
      <li>Start date comes from the form field “Joining date”.</li>
      ${has('ad') ? '<li>New accounts follow firstname.lastname@acme.com.</li>' : ''}
      ${has('approve') ? '<li>Software list per role comes from the service catalog.</li>' : ''}
      ${has('laptop') ? '<li>Laptops are reserved as soon as HR submits the form.</li>' : ''}
    </ul>
`;
  if (flashId) { const el = document.querySelector(`[data-sid="${flashId}"]`); if (el) el.classList.add('flash'); }
}

/* ---------- M2: review ---------- */
function statusChip() {
  if (S.editV && !S.tested) return `<span class="tag amb" style="vertical-align:middle">Editing version ${S.editV} · not live yet</span>`;
  if (S.editV) return `<span class="tag grn" style="vertical-align:middle">Version ${S.editV} · tests passed</span>`;
  return S.tested ? `<span class="tag grn" style="vertical-align:middle">Tests passed</span>` : '<span class="tag" style="vertical-align:middle">Not tested yet</span>';
}
const ASSUMED = {
  ad: ['Email is firstname.lastname@acme.com', '94% of your current accounts use this pattern'],
  slack: ['Adds them to #general and their department channel', 'every department has a #team- channel in your workspace'],
  approve: ['The software for each role comes from your service catalog', 'your catalog already has a bundle per role, such as GitHub and Figma for Engineering']
};
function provenance(s) {
  const out = [], a = S.ans, q = t => `“${esc(t)}”`;
  const said = saidFor(s.id === 'jira' || s.id === 'reminder' ? '' : s.id);
  if (said) out.push(['said', 'You said', q(said)]);
  if (s.id === 'ad' && S.ch.idp && !parse(S.prompt).idp) out.push(['chat', 'You asked Pilot', `Use ${IDPS[S.ch.idp].name} instead of Azure AD`]);
  if (s.id === 'ad' && S.ch.cExpiry) out.push(['chat', 'You asked Pilot', 'Contractor accounts expire after 30 days']);
  if (s.id === 'laptop') {
    out.push(['ans', 'You answered', `${LAPTOPS[a.eng].name} for Engineering, ${LAPTOPS[a.sales].name} for Sales, ${LAPTOPS[a.other].name} for everyone else`]);
    if (a.q3) out.push(['ans', 'You answered', { loaner: 'If none is in stock, request one and assign a loaner', pauseit: 'If none is in stock, pause and tell IT', skip: 'If none is in stock, skip the laptop' }[a.q3]]);
    if (S.lap) out.push(['ans', 'You confirmed', S.lap === 'week' ? 'Reserve it one week before the joining date' : 'Reserve it as soon as HR submits the form']);
  }
  if (s.id === 'slack' && S.ch.cSlack) out.push(['chat', 'You asked Pilot', 'Contractors skip Slack']);
  if (s.id === 'approve') {
    out.push(['ans', 'You answered', { mgrmgr: 'If the manager is away or not set, the manager’s manager decides', itlead: 'If the manager is away or not set, the IT lead decides', pause: 'If the manager is away or not set, pause and notify you' }[a.q2]]);
    if (S.ch.fix) out.push(['ans', 'You chose in testing', S.ch.fix === 'head' ? 'If no manager is set, the department head decides' : 'If no manager is set, the IT lead decides']);
  }
  if (s.id === 'jira' || s.id === 'reminder') out.push(['chat', 'You asked Pilot', s.id === 'jira' ? `Raise a ${esc(S.ch.jira)} access request` : 'Remind the manager on day 1']);
  if (ASSUMED[s.id]) out.push(['asm', 'Pilot assumed', `${ASSUMED[s.id][0]}<span class="pwhy">, because ${ASSUMED[s.id][1]}</span>`]);
  return out.length ? `<ul class="prov">${out.map(([c, l, t]) => `<li><span class="ptag ${c}">${l}</span><span>${t}</span></li>`).join('')}</ul>` : '';
}
function stepCard(s, i) {
  const perms = s.scopes.map(sc => `<span title="${esc(TECH[(s.techKey ? s.techKey + ':' : '') + sc] || '')}">${esc(sc)}</span>`).join(' · ');
  let tone = '', tag = '', issue = '';
  if (s.needsConn) {
    const nm = IDPS[s.idp].name; tone = 'red'; tag = 'Not connected';
    issue = `<div class="issue red"><span>${nm} isn’t connected yet, so this step can’t run.</span><button class="btn sm" type="button" data-act="connReq" data-k="${s.idp}">Connect ${nm}</button></div>`;
  } else if (s.id === 'laptop' && !S.lap) {
    tone = 'amb'; tag = 'Confirm';
    issue = `<div class="issue amb"><span>Pilot assumed the laptop is reserved as soon as HR submits the form.</span><span class="row" style="gap:8px"><button class="btn sm" type="button" data-act="lapWeek">1 week before joining</button><button class="btn sm" type="button" data-act="lapOk">Confirm</button></span></div>`;
  } else if (s.id === 'slack' && !S.slackScope) {
    tone = 'red'; tag = 'Needs permission';
    issue = `<div class="issue red"><span>Slack can invite people but can’t add them to channels yet.</span><button class="btn sm" type="button" data-act="scopeReq">Grant permission</button></div>`;
  }
  const sens = s.sensitive && !tag ? '<span class="tag">IT lead approves</span>' : '';
  const conn = connLine(s);
  return `<article class="card col g8 stepc${tone ? ' t-' + tone : ''}" id="step-${s.id}">
    <div class="row" style="justify-content:space-between;gap:8px"><span class="stitle"><span class="snum">${i}</span>${s.title}</span>${tag ? `<span class="tag ${tone}">${tag}</span>` : sens}</div>
    <p class="stext">${esc(s.text)}</p>
    ${provenance(s)}
    ${conn ? `<p class="connl">${conn}</p>` : ''}
    ${issue}
    <details class="more"><summary>Details</summary>
      <div class="col g6 s13" style="margin-top:8px">
        <div><span class="mut">Uses</span> ${s.sys}</div>
        <div><span class="mut">Allowed to</span> ${perms}</div>
        ${s.sensitive ? '<div><span class="mut">Why the IT lead approves</span> Creating an account is sensitive. Pilot marks any step that creates or changes accounts, or grants admin rights, as sensitive.</div>' : ''}
      </div></details></article>`;
}
function flow(st) {
  const att = id => (id === 'laptop' && !S.lap) ? ' amb' : (id === 'slack' && !S.slackScope) || st.find(x => x.id === id)?.needsConn ? ' red' : '';
  const box = (t, c = '', id = '') => id ? `<button type="button" class="fbox ${c}${att(id)}" data-act="toStep" data-sid="${id}">${t}</button>` : `<div class="fbox ${c}">${t}</div>`;
  const ar = '<div class="farr" aria-hidden="true"></div>';
  const split = (y, n) => `<div class="fsplit"><div class="fbr"><span class="flab">Yes</span><div class="fbox sm">${y}</div></div><div class="fbr"><span class="flab">No</span><div class="fbox sm">${n}</div></div></div>`;
  const parts = [box('HR submits onboarding form<span class="fsub">status “New hire”</span>', 'trig')];
  st.forEach((s, i) => {
    const n = `<span class="fnum">${i + 1}</span>`;
    parts.push(ar);
    if (s.id === 'laptop') parts.push(box(`${n}Laptop in stock?`, 'q', 'laptop') + split('Reserve it', S.ans.q3 === 'loaner' ? 'Request + loaner' : S.ans.q3 === 'pauseit' ? 'Pause, tell IT' : S.ans.q3 === 'skip' ? 'Skip laptop' : 'Not decided'));
    else if (s.id === 'slack' && S.ch.cSlack) parts.push(box(`${n}Contractor?`, 'q', 'slack') + split('Skip Slack', 'Slack invite'));
    else if (s.id === 'slack') parts.push(box(`${n}Slack invite<span class="fsub">#general and team channel</span>`, '', 'slack'));
    else if (s.id === 'ad') parts.push(box(`${n}${idpName()} account${S.ch.cExpiry ? '<span class="fsub">contractors expire in 30 days</span>' : ''}`, '', 'ad'));
    else if (s.id === 'approve') {
      const fb = S.ch.fix === 'head' ? 'Dept head, HR told' : S.ch.fix === 'itlead' || S.ans.q2 === 'itlead' ? 'IT lead decides' : S.ans.q2 === 'pause' ? 'Pause, notify you' : 'Manager’s manager';
      parts.push(box(`${n}Manager on record?`, 'q', 'approve') + split('Manager approves', fb));
    }
    else parts.push(box(`${n}${s.title}`, '', s.id));
  });
  parts.push(ar, '<div class="fbox end">Done: hire is ready for day 1</div>');
  return `<div class="flow">${parts.join('')}</div>`;
}
function vReview() {
  const st = steps(), att = attention();
  const azure = st.some(s => s.id === 'ad'), slack = st.some(s => s.id === 'slack');
  const fsPerms = st.filter(s => !/via MCP gateway/.test(s.sys)).reduce((n, s) => n + s.scopes.length, 1);
  return `${stepper()}
  <div class="row" style="gap:12px;align-items:flex-end">
    <div style="flex:1 1 360px"><h1>New-hire onboarding ${statusChip()}</h1>
      <p class="mut" id="attHint">${att.length ? `Sort out the ${att.length} highlighted step${att.length > 1 ? 's' : ''} to run tests.` : 'Check each step, then run tests.'}</p></div>
  </div>
  <div class="cols">
    <section class="c-main col g10">
      <div class="when"><strong>Runs when</strong> HR submits a new hire in the onboarding form, usually about 2 weeks before the joining date.</div>
      ${st.map((s, i) => stepCard(s, i + 1)).join('')}
    </section>
    <aside class="c-side col g14 stick">
      <div class="card col g10 flowcard" style="padding:16px 18px"><h2>Logic preview</h2><p class="s13 mut" style="margin-top:-4px">What happens for each new hire. Tap a box to see its step.</p>${flow(st)}</div>
    </aside>
  </div>
  ${footer(['clarify', 'Questions'], `<button class="btn" type="button" data-act="go" data-v="edit">${SPARK} Edit with Pilot</button>`, `<button class="btn p" type="button" data-act="runTests" ${att.length ? 'disabled aria-describedby="attHint"' : ''}>Run tests</button>`)}`;
}

/* ---------- M2: edit by chat ---------- */
const CHAT_IDEAS = ['Skip Slack for contractors and give them an account that expires after 30 days', 'Create an AWS account instead of Azure AD', 'Also create their Jira licence', 'Remind the manager on day 1'];
function pilotSay(text, extra = '') { S.chat.push({ from: 'pilot', text, extra }); }
function interpret(raw) {
  const t = raw.toLowerCase();
  S.chat.push({ from: 'me', text: raw });
  const neg = /\b(don'?t|do not|no|not|skip|remove|drop|delete|without|stop|instead|replace|swap|switch|rather than|move)\b/.test(t);
  const idpKey = Object.keys(IDPS).find(k => IDPS[k].re.test(t));
  const mentionsAzure = /azure|entra|\bad\b|active directory|microsoft account/.test(t);

  // 1. Swap where the account is created (AWS, Google Workspace, Okta)
  if (idpKey) {
    const d = IDPS[idpKey];
    if (!has('ad')) return pilotSay(`This draft has no account step to change. Add an account step from the describe screen first.`);
    if (S.ch.idp === idpKey) return pilotSay(`The draft already creates the account in ${d.name}.`);
    S.pending = { idp: idpKey };
    pilotSay(`I’ve proposed creating the account in ${d.name} instead of ${idpName()}. ${S.conn[idpKey] ? '' : `${d.name} isn’t connected through MCP gateway yet, so after you apply this the step will need a connection before tests can run. `}Review the change on the right.`, S.conn[idpKey] ? '' : 'conn:' + idpKey);
    return;
  }
  // 2. Apps with no connection: offer the closest action
  const app = NO_CONN.find(([, re]) => re.test(t));
  if (app) {
    const [nm] = app;
    if (S.ch.jira === nm) return pilotSay(`A ${nm} access request is already in the draft.`);
    pilotSay(`I can’t do that yet: ${nm} isn’t connected in MCP gateway, so I have no action that sets up ${nm} directly. The closest I can do is raise a “${nm} access” request from your service catalog.`, 'app:' + nm);
    return;
  }
  // 3. Contractor rules
  const contractor = /contractor|temp\b|temps\b|temporary|freelanc|consultant|vendor|part.?time/.test(t);
  if (contractor || /30.?day|expir|time.?limited/.test(t)) {
    const wantSlack = /slack/.test(t), wantExp = /expir|30.?day|days|temporary account|time.?limited|end date/.test(t);
    if (!wantSlack && !wantExp) { pilotSay('What should change for contractors? I can skip Slack for them, give them an account that expires after 30 days, or both.', 'askContractor'); return; }
    const p = { cSlack: wantSlack && has('slack') && !S.ch.cSlack, cExpiry: wantExp && has('ad') && !S.ch.cExpiry };
    if (!p.cSlack && !p.cExpiry) return pilotSay('That’s already how the draft works for contractors.');
    S.pending = p;
    const n = (p.cSlack ? 1 : 0) + (p.cExpiry ? 1 : 0);
    pilotSay(`I’ve proposed ${n} change${n > 1 ? 's' : ''}, using the form field “Employment type”. Review ${n > 1 ? 'them' : 'it'} on the right before I apply ${n > 1 ? 'them' : 'it'}.`);
    return;
  }
  // 4. Day 1 reminder
  if (/remind|nudge|\bping\b|notify the manager|tell the manager|day 1|day one|first day|joining date|start date/.test(t)) {
    if (S.ch.reminder) return pilotSay('A day 1 reminder is already in the draft.');
    S.pending = { reminder: true };
    return pilotSay('I’ve proposed a new last step that reminds the manager on the joining date. Review it on the right before I apply it.');
  }
  // 5. Removing a step
  if (neg) {
    if (mentionsAzure) return pilotSay('Every new hire still needs an account somewhere. Where should I create it instead?', 'askIdp');
    const target = [['slack', /slack/], ['laptop', /laptop|device|hardware/], ['approve', /approv|software access/]].find(([, re]) => re.test(t));
    if (target) {
      const [id] = target, st = steps().find(x => x.id === id);
      if (!st) return pilotSay('That step isn’t in the draft.');
      S.pending = { off: [...S.ch.off, id] };
      return pilotSay(`I’ve proposed removing “${st.title}” for every hire. If you only meant some people, such as contractors, say who and I’ll add a condition instead.`);
    }
  }
  pilotSay('I couldn’t map that to an action I can run from here. I can change where the account is created (AWS, Google Workspace or Okta), change the rules for contractors, add a day 1 reminder, remove a step, or raise an access request for an app that isn’t connected. Try saying it another way, or ask for one change at a time.', 'unknown');
}
function chatHtml() {
  const msgs = S.chat.length ? S.chat : [{ from: 'pilot', text: 'Tell me what to change in plain language. I show you exactly what changes before anything is applied.' }];
  return msgs.map(m => m.from === 'me'
    ? `<div class="bubble-me">${esc(m.text)}</div>`
    : `<div class="pilot"><span class="pilot-av">${SPARK}</span><div class="col g8 fmsg${/^(app:|conn:|unknown)/.test(m.extra || '') ? ' warn' : ''}"><span>${esc(m.text)}</span>${
        (m.extra || '').startsWith('app:') && S.ch.jira !== m.extra.slice(4) ? `<div class="row" style="gap:8px"><button class="btn sm" type="button" data-act="jiraReq" data-v="${esc(m.extra.slice(4))}">Add catalog request</button></div>`
        : (m.extra || '').startsWith('conn:') && !S.conn[m.extra.slice(5)] ? `<div class="row"><button class="btn sm" type="button" data-act="connReq" data-k="${m.extra.slice(5)}">Connect ${IDPS[m.extra.slice(5)].name}</button></div>`
        : m.extra === 'askIdp' ? '<div class="row" style="gap:8px">' + Object.values(IDPS).map(d => `<button class="btn sm" type="button" data-act="say" data-t="Create the account in ${d.name} instead of Azure AD">${d.name}</button>`).join('') + '</div>'
        : m.extra === 'askContractor' ? '<div class="row" style="gap:8px"><button class="btn sm" type="button" data-act="say" data-t="Skip Slack for contractors">Skip Slack</button><button class="btn sm" type="button" data-act="say" data-t="Contractor accounts expire after 30 days">30-day account</button><button class="btn sm" type="button" data-act="say" data-t="Skip Slack for contractors and give them an account that expires after 30 days">Both</button></div>'
        : m.extra === 'applied' ? `<div class="row" style="gap:8px"><button class="btn sm p" type="button" data-act="go" data-v="review">Back to review</button>${S.undo && m.u === S.undo.length - 1 && !m.undone ? '<button class="btn sm" type="button" data-act="undoEdit">Undo</button>' : ''}</div>` : ''
      }</div></div>`).join('');
}
function diffHtml() {
  const p = S.pending;
  if (!p) {
    const applied = [S.ch.cExpiry && 'Contractor accounts expire after 30 days', S.ch.cSlack && 'Contractors skip Slack', S.ch.jira && `${S.ch.jira} access request added`, S.ch.idp && `Account created in ${IDPS[S.ch.idp].name}`, ...S.ch.off.map(o => `Removed the ${o === 'approve' ? 'approval' : o} step`), S.ch.reminder && 'Day 1 reminder for the manager', S.ch.fix && 'Fallback approver when no manager is set'].filter(Boolean);
    return `<h2>Proposed changes</h2><p class="mut s13">Nothing yet. Ask Pilot on the left.</p>
      ${applied.length ? `<p class="lbl" style="margin-top:8px">Already applied</p><ul class="s13" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px">${applied.map(a => `<li>${a}</li>`).join('')}</ul>` : ''}`;
  }
  const changed = [], same = [];
  const before = steps(), after = steps({ ...S.ch, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)) });
  before.forEach(b => { if (!after.find(x => x.id === b.id)) changed.push(`<div class="diff col g6"><div style="font-weight:600">${b.title} <span class="chip red">Removed</span></div><div class="ddel">${esc(b.text)}</div></div>`); });
  after.forEach((s, i) => {
    const b = before.find(x => x.id === s.id);
    if (!b) changed.push(`<div class="diff col g6"><div style="font-weight:600">${i + 1}. ${s.title} <span class="chip grn">New step</span></div><div class="dadd"><strong>+ Added:</strong> ${esc(s.text)}</div></div>`);
    else if (b.title !== s.title) {
      changed.push(`<div class="diff col g6"><div style="font-weight:600">${i + 1}. ${s.title}</div><div class="ddel">${b.title}: ${esc(b.text)}</div><div class="dadd"><strong>+ Replaced with:</strong> ${esc(s.text)}</div>${s.needsConn ? `<div class="s13" style="color:var(--red)"><strong>Needs a connection:</strong> ${IDPS[s.idp].name} isn’t connected through MCP gateway yet. The step can’t run or be tested until you connect it.</div>` : ''}</div>`);
    } else if (b.text !== s.text) {
      const add = s.text.replace(b.text, '').trim() || s.text;
      changed.push(`<div class="diff col g6"><div style="font-weight:600">${i + 1}. ${s.title}</div><div class="ddel">${esc(b.text)}</div><div class="dadd"><strong>+ Changed:</strong> ${esc(add)}</div></div>`);
    } else same.push(`<span class="chip">${i + 1}. ${s.title}: unchanged</span>`);
  });
  return `<div class="row" style="justify-content:space-between"><h2>Proposed changes</h2><span class="s13 mut">${changed.length} change${changed.length > 1 ? 's' : ''} · ${same.length} unchanged</span></div>
    ${changed.join('')}<div class="row" style="gap:6px">${same.join('')}</div>
    <div class="row" style="border-top:1px solid var(--line);padding-top:14px">
      <button class="btn p" type="button" data-act="applyEdit">Apply ${changed.length} change${changed.length > 1 ? 's' : ''}</button>
      <button class="btn" type="button" data-act="discardEdit">Discard</button>
      <span class="s13 mut">Tests run again after this.</span></div>`;
}
function vEdit() {
  return `${stepper()}
  <div class="row" style="gap:12px;align-items:flex-end">
    <div style="flex:1 1 360px"><h1>New-hire onboarding ${statusChip()}</h1><p class="mut">Ask for a change. You see it before it’s applied.</p></div>
  </div>
  <div class="cols">
    <section class="card c-half col g12" style="padding:18px">
      <h2>Chat with Pilot</h2>
      <div class="col g12" id="chatLog">${chatHtml()}</div>
      <form id="askForm" class="col g8" style="border-top:1px solid var(--line);padding-top:12px">
        <label for="ask" class="s13" style="font-weight:600">Ask for a change</label>
        <div class="row" style="gap:8px;flex-wrap:nowrap"><input id="ask" type="text" autocomplete="off" placeholder="For example: remind the manager on day 1" style="flex:1;font-size:16px;min-height:40px"><button class="btn" type="submit" id="sendBtn" disabled>Send</button></div>
        <div class="row" style="gap:6px">${CHAT_IDEAS.map(t => `<button type="button" class="chip add" data-act="say" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      </form>
    </section>
    <section class="card c-half col g12" style="padding:18px" id="diffBox">${diffHtml()}</section>
  </div>
  ${footer(['review', 'Review'], '', '')}`;
}

/* ---------- M3: test on synthetic hires ---------- */
const BASE_HIRES = [
  { name: 'Ananya Iyer', dept: 'Engineering', office: 'Bengaluru', type: 'Full-time', mgr: 'Rohan Gupta', case: 'Full-time, standard' },
  { name: 'Rahul Menon', dept: 'Sales', office: 'Bengaluru', type: 'Full-time', mgr: 'Sanjay Kulkarni', case: 'Full-time, standard' },
  { name: 'Meera Das', dept: 'Finance', office: 'Bengaluru', type: 'Contractor', mgr: 'Divya Shetty', case: 'Contractor', why: 'Contractors follow different rules, and 1 in 8 of your hires is a contractor' },
  { name: 'Neha Kapoor', dept: 'Engineering', office: 'Bengaluru', type: 'Full-time', mgr: 'Rohan Gupta', case: 'Email already taken', edge: true, emailTaken: true, why: '38 of your current accounts would clash with a new hire’s name' },
  { name: 'Karan Gill', dept: 'Engineering', office: 'Bengaluru', type: 'Intern', mgr: 'Rohan Gupta', case: 'Laptop out of stock', edge: true, oos: true, why: 'MacBook Pro 14 ran out twice in the last 3 months' },
  { name: 'Vikram Shah', dept: 'Sales', office: 'Bengaluru', type: 'Full-time', mgr: '', case: 'No manager on record', edge: true, why: '7 of the last 60 onboarding forms had the Manager field empty' }
];
/* Extra cases Pilot offers once the first run is done */
const MORE_HIRES = [
  { name: 'Aditi Rao', dept: 'Design', office: 'Bengaluru', type: 'Full-time', mgr: 'Tara Joseph', case: 'Rehire', edge: true, emailTaken: true, rehire: true, why: '4 people rejoined this year, and their old accounts are disabled, not deleted' },
  { name: 'Imran Sheikh', dept: 'Sales', office: 'Bengaluru', type: 'Full-time', mgr: 'Sanjay Kulkarni', case: 'Joining date already passed', edge: true, late: true, why: '3 forms this quarter arrived after the person had already joined' }
];
const HEADS = { Engineering: 'Meghna Pillai', Sales: 'Kavya Nair', Finance: 'Suresh Iyer', Design: 'Tara Joseph', HR: 'Nisha Verma' };
const hires = () => S.hires || BASE_HIRES;
const emailOf = h => h.name.toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/\s+/g, '.');

function simulate(h) {
  const a = S.ans, tr = [];
  const lapKey = h.dept === 'Engineering' ? a.eng : h.dept === 'Sales' ? a.sales : a.other;
  steps().forEach(s => {
    if (s.id === 'ad') {
      const aws = s.idp === 'aws', u = emailOf(h) + (h.emailTaken ? '2' : ''), base = aws ? emailOf(h) : emailOf(h) + '@acme.com';
      let note = aws ? `AWS user ${u} created` : `${u}@acme.com created${s.idp ? ' in ' + IDPS[s.idp].name : ''}`;
      if (h.rehire) note += `. Their old account ${base} is disabled, so Pilot’s rule created a new one with a number and kept the old one untouched`;
      else if (h.emailTaken) note += `. ${base} already belongs to someone, so Pilot’s rule added a number`;
      if (h.type === 'Contractor') {
        if (S.ch.cExpiry) note += ', expires 30 days after start';
        else return tr.push({ s, r: 'warn', note: note + '. Contractor got a permanent account: no rule for contractors yet' });
      }
      tr.push({ s, r: 'ok', note: note + ', after the IT lead’s run-time approval' });
    } else if (s.id === 'laptop') {
      const l = LAPTOPS[lapKey].name;
      if (h.oos) {
        if (a.q3 === 'loaner') tr.push({ s, r: 'ok', note: `${l} out of stock: loaner assigned and purchase request raised` });
        else if (a.q3 === 'pauseit') tr.push({ s, r: 'pause', note: `${l} out of stock: run paused and IT team notified, as you chose` });
        else tr.push({ s, r: 'warn', note: `${l} out of stock: skipped, the hire starts without a laptop` });
      } else if (h.late) tr.push({ s, r: 'ok', note: `Joining date has passed: ${l} reserved straight away, marked urgent, and the manager told` });
      else tr.push({ s, r: 'ok', note: `${l} reserved${S.lap === 'week' ? ' for one week before the joining date' : ''}` });
    } else if (s.id === 'slack') {
      if (h.type === 'Contractor' && S.ch.cSlack) tr.push({ s, r: 'skip', note: 'Skipped for a contractor' });
      else tr.push({ s, r: h.type === 'Contractor' ? 'warn' : 'ok', note: h.type === 'Contractor' ? 'Contractor invited to Slack: no rule for contractors yet' : 'Invited, added to #general and #team-' + h.dept.toLowerCase() });
    } else if (s.id === 'approve') {
      if (h.mgr) tr.push({ s, r: 'ok', note: `Approval request sent to ${h.mgr}` });
      else if (S.ch.fix === 'head') tr.push({ s, r: 'ok', note: `No manager set: sent to department head ${HEADS[h.dept] || 'on record'}, HR told the field is empty` });
      else if (S.ch.fix === 'itlead' || a.q2 === 'itlead') tr.push({ s, r: 'ok', note: 'No manager set: sent to the IT lead, Arjun Rao' });
      else if (a.q2 === 'pause') tr.push({ s, r: 'pause', note: `No manager set: run paused and you were notified in ${notifyLabel()}` });
      else tr.push({ s, r: 'fail', note: 'The Manager field is empty, so there is no manager and no manager’s manager to ask. The approval would never be sent.' });
    } else if (s.id === 'jira') tr.push({ s, r: 'ok', note: '“Jira access” request raised for the Jira admins' });
    else if (s.id === 'reminder') tr.push({ s, r: 'ok', note: 'Reminder scheduled for the joining date, 9 AM' });
  });
  const failAt = tr.findIndex(x => x.r === 'fail');
  if (failAt >= 0) tr.splice(failAt + 1);   // a failed step stops the run
  return { tr, status: failAt >= 0 ? 'fail' : 'pass', failAt };
}

function startRun() {
  S.run = { state: 'running', results: [], sel: null, at: nowT() };
  render();
  const list = hires(); let i = 0;
  const next = () => {
    if (S.view !== 'test' || !S.run || S.run.state !== 'running') return;
    if (i >= list.length) {
      S.run.state = 'done';
      const pass = S.run.results.filter(r => r.status === 'pass').length;
      const firstFail = S.run.results.findIndex(r => r.status === 'fail');
      S.run.sel = firstFail >= 0 ? firstFail : list.length - 1;
      S.tested = pass === list.length;
      S.lastPass = `${pass} of ${list.length} passed`;
      if (!S.firstRun) S.firstRun = { pass, of: list.length };
      audit('Test run', `${S.lastPass}${S.ch.fix ? ' after 1 fix' : ''}`);
      render(); return;
    }
    S.run.results.push(simulate(list[i])); i++;
    renderRunTable(); setTimeout(next, 420 * SPEED);
  };
  setTimeout(next, 300 * SPEED);
}
const R_ICON = { ok: '<span class="ok">✓</span>', skip: '<span class="ok" style="background:#EEF1F5;color:#5A6270">–</span>', warn: '<span class="ok" style="background:var(--amb-l);color:var(--amb)">!</span>', pause: '<span class="ok" style="background:var(--blue-l);color:var(--blue-d)">II</span>', fail: '<span class="ok" style="background:var(--red-l);color:var(--red)">✕</span>' };
function resultCell(i) {
  const r = S.run?.results[i];
  if (!r) return S.run?.state === 'running' && i === S.run.results.length ? '<span class="row" style="gap:8px"><span class="spin"></span><span class="s13 mut">Running</span></span>' : '<span class="s13 mut">Queued</span>';
  if (r.status === 'fail') return `<span class="chip red">Failed at step ${r.failAt + 1}</span>`;
  const extra = r.tr.find(x => x.r === 'pause') ? 'Paused as designed' : r.tr.find(x => x.r === 'skip') ? 'Slack skipped' : r.tr.find(x => x.r === 'warn') ? 'Passed with a warning' : '';
  return `<span class="chip grn">Passed</span>${extra ? ` <span class="s13 ${r.tr.find(x => x.r === 'warn') ? '' : 'mut'}" style="${r.tr.find(x => x.r === 'warn') ? 'color:var(--amb)' : ''}">${extra}</span>` : ''}`;
}
function renderRunTable() {
  const tb = $('#runBody'); if (!tb) return;
  tb.innerHTML = hires().map((h, i) => `<tr class="${S.run?.sel === i ? 'sel' : ''}${S.run?.results[i] ? ' clk' : ''}" data-act="${S.run?.results[i] ? 'selRow' : ''}" data-i="${i}" tabindex="${S.run?.results[i] ? 0 : -1}">
    <th scope="row">${esc(h.name)}<div class="s13 mut" style="font-weight:400">${esc(h.dept)} · ${esc(h.type)}</div></th>
    <td>${h.edge ? '<span class="chip amb">Edge case</span> ' : ''}${esc(h.case)}${h.why ? `<div class="s13 mut" style="margin-top:3px">Why: ${esc(h.why)}</div>` : ''}</td><td>${resultCell(i)}</td></tr>`).join('');
}
function tracePanel() {
  const run = S.run;
  if (!run || run.state !== 'done') return `<h2>Step-by-step trace</h2><p class="s13 mut">Each hire runs through every step in dry-run mode. Pick a row to see what happened.</p>`;
  const h = hires()[run.sel], r = run.results[run.sel];
  const row = (icon, cls, title, note) => `<li class="trow${cls ? ' r-' + cls : ''}">${icon}<div class="col" style="gap:2px"><span class="tt">${title}</span>${note ? `<span class="tn">${note}</span>` : ''}</div></li>`;
  const steps0 = row('<span class="ok">✓</span>', '', 'Trigger: form received', h.mgr ? '' : 'The Manager field is empty');
  const list = r.tr.map((x, i) => row(R_ICON[x.r], x.r, `${i + 1}. ${x.s.title}`, esc(x.note))).join('');
  const notRun = steps().slice(r.tr.length).map((s, j) => row('<span class="pend"></span>', 'nr', `${r.tr.length + j + 1}. ${s.title}`, 'Not reached')).join('');
  const fail = r.status === 'fail';
  return `<div class="tsum ${fail ? 'bad' : ''}"><h2>${esc(h.name)}</h2><span class="s13">${esc(h.dept)} · ${esc(h.case)} · <strong>${fail ? `Failed at step ${r.failAt + 1}` : 'Passed'}</strong></span>${h.why ? `<span class="s13 mut">Why Pilot tested this: ${esc(h.why)}</span>` : ''}</div>
    <ol class="trace">${steps0}${list}${notRun}</ol>
    ${fail ? `<div class="fixbox col g10"><p><strong>Pilot suggests:</strong> when no manager is set, send the approval to the department head (${esc(h.dept)}: ${HEADS[h.dept] || 'on record'}) and tell HR the field is missing.</p>
      <div class="row" style="gap:8px"><button class="btn p sm" type="button" data-act="applyFix">Apply fix and re-run all</button><button class="btn sm" type="button" data-act="otherApprover">Choose another approver</button></div>
      <div id="otherBox" hidden class="col g6"><p class="s13 mut">Who approves when no manager is set?</p>
        <div class="row" style="gap:8px"><button class="btn sm" type="button" data-act="fixWith" data-v="head">Department head</button><button class="btn sm" type="button" data-act="fixWith" data-v="itlead">IT lead, Arjun Rao</button></div></div></div>` : ''}`;
}
function vTest() {
  const run = S.run, list = hires(), done = run?.state === 'done';
  const pass = done ? run.results.filter(r => r.status === 'pass').length : 0;
  const edges = list.filter(h => h.edge).length;
  const canDeploy = done && pass === list.length && edges > 0;
  const fails = done ? list.length - pass : 0;
  const lockWhy = !done ? 'It unlocks when the test run finishes and every test passes.'
    : fails ? `${fails} test${fails > 1 ? 's are' : ' is'} failing. Every test has to pass, so a known problem never goes live.`
    : 'Add at least one edge case to the test run first.';
  const title = !run || run.state === 'idle' ? `Ready to test ${list.length} synthetic hires` : run.state === 'running' ? `Running ${list.length} test hires…` : `Dry run on ${list.length} synthetic hires`;
  return `${stepper()}
  <div class="row" style="gap:12px;align-items:flex-end">
    <div style="flex:1 1 360px"><h1>${title}</h1><p class="mut">Made-up hires from your real departments and laptops. Nothing is written to real systems.</p></div>
    <button class="btn ghost" type="button" data-act="addHire"${run?.state === 'running' ? ' disabled' : ''}>Add test hire</button>
    ${done || !run ? `<button class="btn ghost" type="button" data-act="rerun">${run ? 'Run tests again' : 'Run tests'}</button>` : ''}
  </div>
  <div class="cols">
    <section class="c-main col g8">
      <div class="card" style="overflow:hidden"><table class="t stack"><thead><tr><th scope="col">Test hire</th><th scope="col">Case</th><th scope="col">Result</th></tr></thead><tbody id="runBody"></tbody></table></div>
      <p class="s13 mut">Pilot picked ${edges} tricky cases from your own data. Pick a row to see each step.</p>
      ${done && !S.moreAdded ? `<div class="card col g10 suggest" style="padding:14px 16px"><p class="row" style="gap:8px;flex-wrap:nowrap;align-items:flex-start">${SPARK}<span><strong>Pilot suggests 2 more cases</strong></span></p>
        <ul class="s13" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px">${MORE_HIRES.map(h => `<li><strong>${h.case}:</strong> ${esc(h.why)}.</li>`).join('')}</ul>
        <div class="row"><button class="btn sm" type="button" data-act="addMore">Add both and re-run</button></div></div>` : ''}
    </section>
    <aside class="card c-side col g12" style="padding:18px" id="tracePanel">
      ${done ? `<div class="score"><div class="row" style="justify-content:space-between;align-items:baseline"><span class="big">${pass} of ${list.length}</span><span class="s13" style="font-weight:600;color:${pass === list.length ? 'var(--grn)' : 'var(--red)'}">${pass === list.length ? 'All passed' : `${list.length - pass} failed`}</span></div>
        <div class="bar" style="height:10px"><span style="width:${Math.round(pass / list.length * 100)}%;background:#1F8A4C"></span><span class="bad" style="width:${Math.round((list.length - pass) / list.length * 100)}%"></span></div>
        <span class="s13">Tested at ${run.at}</span></div>` : ''}
      ${tracePanel()}
    </aside>
  </div>
  ${footer(['review', 'Review'], !canDeploy ? `<span class="lockmsg" role="status" title="${lockWhy}"><strong>Deploy is locked:</strong> ${!done ? 'tests are running' : fails ? `${fails} test${fails > 1 ? 's' : ''} failing` : 'add an edge case'}</span>${done && fails ? '<button class="btn sm" type="button" data-act="fixWithPilot">Fix with Pilot</button>' : ''}` : '<span class="s13" style="color:var(--grn);font-weight:600">Every test passed. You can deploy.</span>', `<button class="btn p" type="button" data-act="toDeploy"${canDeploy ? '' : ` disabled title="${lockWhy}"`}>Continue to deploy</button>`)}`;
}
function addHireForm() {
  modal(`<h2>Add test hire</h2><p class="s13 mut">Made-up details only. The hire is added to this test run, never to your directory.</p>
    <form id="hireForm" class="col g10">
      <label class="col g6 s13">Name<input id="hName" type="text" value="Sana Qureshi" style="font-size:16px"></label>
      <label class="col g6 s13">Department<select id="hDept"><option>Engineering</option><option>Sales</option><option>Finance</option><option>Design</option><option>HR</option></select></label>
      <div class="row" style="gap:10px">
        <label class="col g6 s13" style="flex:1">Employment type<select id="hType"><option>Full-time</option><option>Intern</option><option>Contractor</option></select></label>
        <label class="col g6 s13" style="flex:1">Manager<select id="hMgr"><option value="Rohan Gupta">On record</option><option value="">Not set</option></select></label></div>
      <label class="opt s13"><input id="hOos" type="checkbox"> Their laptop is out of stock</label>
      <label class="opt s13"><input id="hDup" type="checkbox"> Their email address is already taken</label>
      <div class="row"><button class="btn p" type="submit">Add test hire</button><button class="btn" type="button" data-act="closeModal">Cancel</button></div>
    </form>`);
}

/* ---------- M4: deploy with control ---------- */
const DEPTS = ['Engineering', 'Sales', 'Finance', 'Design', 'HR'];
const HIRES_PM = { Engineering: 6, Sales: 4, Finance: 1, Design: 1, HR: 1 };
const dep0 = () => ({ scope: 'dept', dept: 'Engineering', office: 'Bengaluru', editors: ['IT admins group'], publish: 'me', trigger: 'form', approval: true, note: null });
const D = () => (S.dep = S.dep || dep0());
const scopeLabel = () => D().scope === 'all' ? 'everyone' : D().dept;
const HIRES_ALL = 13;
const hiresPm = () => D().scope === 'all' ? HIRES_ALL : HIRES_PM[D().dept];
function versionNote() {
  const st = steps(), parts = [];
  if (st.some(x => x.id === 'ad')) parts.push(idpName() + ' account' + (S.ch.cExpiry ? ' (30-day expiry for contractors)' : ''));
  if (st.some(x => x.id === 'laptop')) parts.push('laptop by department' + (S.ans.q3 === 'loaner' ? ' with loaner fallback' : '') + (S.lap === 'week' ? ', reserved one week before joining' : ''));
  if (st.some(x => x.id === 'slack')) parts.push(S.ch.cSlack ? 'Slack for full-time staff and interns' : 'Slack for every hire');
  if (st.some(x => x.id === 'approve')) parts.push('manager approval' + (S.ch.fix === 'head' ? ' with department-head fallback' : S.ch.fix === 'itlead' ? ' with IT lead fallback' : ''));
  if (S.ch.jira) parts.push('Jira access request');
  if (S.ch.reminder) parts.push('day 1 reminder');
  const s = parts.join(', ') + '.';
  return s.charAt(0).toUpperCase() + s.slice(1) + (st.length ? '' : '');
}
const CONN_BY = 'Arjun Rao, the IT lead,';
const CONN_BY2 = 'Arjun Rao, the IT lead';
const CONN_ON = '4 Nov';
/* Who set up each MCP gateway connection, and with what. Azure AD and Slack were connected before this workflow. */
function connLine(s) {
  if (s.id === 'ad' && !s.idp) return `${CONN_BY} connected Azure AD to MCP gateway on ${CONN_ON} with two permissions: create accounts only in the “New hires” folder, and add people to groups. This step reuses that connection, so nothing new is granted.`;
  if (s.id === 'ad' && s.idp) return S.conn[s.idp] ? `You connected ${IDPS[s.idp].name} to MCP gateway today with 2 permissions.` : '';
  if (s.id === 'slack') return `${CONN_BY} connected Slack to MCP gateway on ${CONN_ON} with one permission: invite people. ${S.slackScope ? 'You granted “add people to channels” for this workflow today.' : 'Adding people to channels needs one more permission.'}`;
  return '';
}
function scopesList() {
  const out = [];
  const st = steps(), acct = st.find(x => x.id === 'ad');
  if (acct) out.push([idpName(), acct.idp ? acct.scopes.join(', ') : 'create accounts in the “New hires” folder only, add people to groups', acct.idp ? 'You connected it today' : `Connected by ${CONN_BY2}, ${CONN_ON}`]);
  if (st.some(x => x.id === 'slack')) out.push(['Slack', 'invite people, add people to channels', `Invite: connected by ${CONN_BY2}, ${CONN_ON}. Channels: ${S.slackScope ? 'granted by you today' : 'not granted yet'}`]);
  const fs = ['read the onboarding form', has('laptop') && 'assign laptops', has('approve') && 'send approvals', S.ch.jira && 'raise service requests', S.ch.reminder && 'send notifications'].filter(Boolean);
  out.push(['Helix', fs.join(', '), 'Built in, no connection needed']);
  return out;
}
function vDeploy() {
  if (!S.tested) return `${stepper()}<section class="card col g12" style="padding:24px;max-width:640px"><h1>Tests come first</h1>
    <p class="mut">This draft hasn’t passed a test run since its last change. A workflow can’t go live until every test passes, including at least one edge case.</p>
    <div class="row"><button class="btn p" type="button" data-act="go" data-v="test">Run tests</button></div></section>`;
  const d = D(), note = d.note ?? versionNote();
  const edges = hires().filter(h => h.edge).length;
  const ed = ['Priya Sharma (owner)', ...d.editors];
  const addable = ['IT admins group', 'Arjun Rao, IT lead', 'Service desk agents'].filter(x => !d.editors.includes(x));
  return `${stepper()}
  <div><h1>Deploy new-hire onboarding</h1><p class="mut">Start small. You can widen it once version 1 runs cleanly.</p></div>
  <div class="cols">
    <section class="c-main col g14">
      <div role="group" class="card qbox"><p class="qh">Who it runs for</p>
        <div class="row" style="gap:8px"><label class="opt"><input type="radio" name="scope" value="dept" data-dep="scope"${d.scope === 'dept' ? ' checked' : ''}><strong>One department:</strong></label>
          <select data-dep="dept" aria-label="Department"${d.scope === 'dept' ? '' : ' disabled'}>${DEPTS.map(x => `<option${x === d.dept ? ' selected' : ''}>${x}</option>`).join('')}</select>
          ${d.scope === 'dept' && d.dept === 'Engineering' ? '<span class="chip grn">Recommended first</span>' : ''}</div>
        <label class="opt"><input type="radio" name="scope" value="all" data-dep="scope"${d.scope === 'all' ? ' checked' : ''}><span><strong>Everyone</strong> · all 8 departments</span></label>
        <p class="s13 mut">It runs each time HR submits a new hire${d.scope === 'all' ? '' : ` in ${esc(d.dept)}`}: about ${hiresPm()} a month, based on the last 6 months of onboarding forms.</p>
        ${d.scope === 'all' ? `<div class="warnbox col g8"><p><strong>This skips the staged rollout.</strong> Version 1 hasn’t run for real in any department yet, so a problem the tests missed would reach every new hire, about ${HIRES_ALL} a month, from the next form. Starting with one department keeps any problem to a few people.</p>
          <label class="opt" style="align-items:flex-start"><input type="checkbox" data-dep="allOk"${d.allOk ? ' checked' : ''} style="margin-top:3px"><span>I understand. Publish to everyone without a staged rollout.</span></label></div>` : ''}
      </div>
      <div role="group" class="card qbox"><p class="qh">Who can do what</p>
        <div class="prow">
          <p class="ptitle">Who can change this workflow</p>
          <div class="row" style="gap:6px">${ed.map((x, i) => `<span class="chip o">${esc(x)}${i ? ` <button type="button" class="x" data-act="rmEditor" data-v="${esc(x)}" aria-label="Remove ${esc(x)}">×</button>` : ''}</span>`).join('')}
            ${addable.length ? `<select data-dep="addEditor" aria-label="Add someone who can change it" style="font-size:13px;min-height:30px"><option value="">+ Add</option>${addable.map(x => `<option>${x}</option>`).join('')}</select>` : ''}</div>
          
        </div>
        <div class="prow">
          <p class="ptitle">Who can make a new version live</p>
          <label class="opt"><input type="radio" name="pub" value="me" data-dep="publish"${d.publish === 'me' ? ' checked' : ''}>Only Priya Sharma</label>
          <label class="opt" style="align-items:flex-start"><input type="radio" name="pub" value="two" data-dep="publish"${d.publish === 'two' ? ' checked' : ''} style="margin-top:3px"><span>Priya Sharma or Arjun Rao, but never alone: one makes it live and the other has to approve it first</span></label>
        </div>
        <div class="prow">
          <p class="ptitle">What starts the workflow</p>
          <label class="opt"><input type="radio" name="trig" value="form" data-dep="trigger"${d.trigger === 'form' ? ' checked' : ''}>Only HR’s onboarding form. Nobody can start it by hand.</label>
          <label class="opt"><input type="radio" name="trig" value="manual" data-dep="trigger"${d.trigger === 'manual' ? ' checked' : ''}>HR’s form, or an IT admin can also start it for a hire who was missed</label>
        </div>
        ${has('ad') ? `<div class="prow"><p class="ptitle">Check before creating accounts</p>
        <label class="opt" style="align-items:flex-start"><input type="checkbox" data-dep="approval"${d.approval ? ' checked' : ''} style="margin-top:3px"><span>The IT lead approves each ${idpName()} account before it’s created.<span class="s13 mut" style="display:block;margin-top:2px">Why this step: creating an account is marked sensitive. Pilot marks any step that creates or changes accounts, or grants admin rights, as sensitive.</span></span></label>
        ${d.approval ? '' : `<p class="err">${idpName()} accounts would be created with no person checking them first. The audit log will record that you turned this off.</p>`}</div>` : ''}
      </div>
      <details class="card more pad"><summary>Permissions this workflow uses</summary>
        ${scopesList().map(([n, sc, by]) => `<div class="col" style="gap:2px;padding:8px 0;border-bottom:1px solid var(--line)"><span><strong>${n}</strong> · ${sc}</span><span class="s13 mut">${by}</span></div>`).join('')}
        <p class="s13 mut">MCP gateway enforces these on every run.</p>
      </details>
    </section>
    <aside class="c-side col g14">
      <div class="card col g10" style="padding:18px">
        <div class="row" style="justify-content:space-between"><h2>Version ${S.editV || 1}</h2><span class="tag grn">Tests passed</span></div>
        <label for="vnote" class="s13" style="font-weight:600">What’s in this version</label>
        <textarea id="vnote" rows="4" style="font-size:14px">${esc(note)}</textarea>
        <div class="s13 mut">Tested today, ${S.run?.at || nowT()} · ${edges} edge case${edges === 1 ? '' : 's'} included</div>
        <p class="s13 mut">You can roll back any time.</p>
      </div>
      <details class="card more pad"><summary>History</summary><div class="col g10" style="margin-top:10px">${dlButton('deploy')}
        <ul class="audit">${S.log.slice(-8).map(l => `<li><strong>${esc(l.who)}</strong> ${esc(l.what)} <span class="mut">· ${l.t}</span></li>`).join('')}</ul></div></details>
    </aside>
  </div>
  ${footer(['test', 'Test'], d.scope === 'all' && !d.allOk ? '<span class="lockmsg">Tick the box under Everyone to publish without a staged rollout.</span>' : '', `<button class="btn p" type="button" data-act="publish"${d.scope === 'all' && !d.allOk ? ' disabled' : ''}>Publish to ${esc(scopeLabel())}</button>`)}`;
}
function vPublished() {
  const p = S.published;
  return `${stepper()}
  <section class="card col g14" style="padding:28px;max-width:760px">
    <span class="tag grn" style="align-self:flex-start">Live · version ${S.editV || 1}</span>
    <h1>New-hire onboarding is live for ${esc(p.scope)}</h1>
    <p class="mut">Published by Priya Sharma today at ${p.at}. ${esc(p.note)}</p>
    <ul class="s13" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px">
      <li>The next onboarding form for ${esc(p.scope)} starts a run. Everyone else is still onboarded the way they are today.</li>
      ${p.approval ? `<li>The IT lead gets an approval request before each ${idpName()} account is created.</li>` : `<li>Run-time approval is off, so ${idpName()} accounts are created without a check.</li>`}
      <li>Failures are explained on the workflow’s page, and you can roll back to an earlier version in one click.</li>
    </ul>
    <div class="row" style="border-top:1px solid var(--line);padding-top:14px">
      <button class="btn p" type="button" data-act="toMonitor">${S.editV ? 'Open workflow' : 'See it 3 weeks later'}</button>
    </div>
    ${S.editV ? '' : '<p class="s13 mut">The next screen skips ahead: by then you had widened it to Sales as version 2 and changed the email format.</p>'}
  </section>`;
}

/* ---------- M5: monitor and roll back (3 weeks after go-live) ---------- */
/* One row per new hire. The stat cards filter this one list, so nothing is shown twice. */
const FIRST = ['Sneha', 'Farhan', 'Kavitha', 'Dev', 'Arnav', 'Pooja', 'Yash', 'Tanvi', 'Kabir', 'Nikita', 'Rohan', 'Ira', 'Siddharth', 'Lavanya', 'Omkar', 'Diya', 'Varun', 'Aisha', 'Manav', 'Shreya', 'Kunal', 'Ritu', 'Harsh', 'Megha', 'Advait', 'Zoya', 'Pranav', 'Esha', 'Neel', 'Simran', 'Tarun', 'Anjali', 'Gaurav', 'Bhavna'];
const LAST = ['Pillai', 'Ali', 'Rao', 'Malhotra', 'Joshi', 'Nair', 'Bhatt', 'Kulkarni', 'Sethi', 'Reddy', 'Das', 'Menon', 'Chopra', 'Iyer', 'Patil', 'Shah', 'Gupta', 'Khan', 'Verma', 'Ghosh', 'Mehta', 'Bose', 'Saxena', 'Hegde', 'Kapoor', 'Sinha', 'Desai', 'Rana', 'Arora', 'Mishra', 'Jain', 'Pandey', 'Tiwari', 'Dutta'];
function runs0() {
  const special = [
    { n: 'Rohit Menon', d: 'Sales', day: 22, h: '10:14', st: 'fail', v: 2, mail: 'rohit.menon' },
    { n: 'Aditya Rao', d: 'Engineering', day: 21, h: '16:05', st: 'wait', v: 2, who: 'Arjun Rao (IT lead)', what: 'approve the account', since: '1 day, 18 hours' },
    { n: 'Riya Sen', d: 'Sales', day: 21, h: '11:22', st: 'fail', v: 2, mail: 'riya.sen' },
    { n: 'Ishaan Bose', d: 'Sales', day: 19, h: '12:30', st: 'wait', v: 2, who: 'Sanjay Kulkarni (manager)', what: 'approve software access', since: '4 days' }
  ];
  const out = [];
  let k = 0;
  // 17 runs on version 2 (18 to 22 Dec), then 21 on version 1 (9 to 17 Dec)
  for (let i = 0; i < 38; i++) {
    const v = i < 17 ? 2 : 1;
    const sp = special.find(s => out.filter(o => o.sp).length === special.indexOf(s) && [0, 3, 5, 9][special.indexOf(s)] === i);
    if (sp) { out.push({ ...sp, sp: 1, t: `${sp.day} Dec, ${sp.h}` }); continue; }
    const day = v === 2 ? 22 - Math.floor(i / 4) : 17 - Math.floor((i - 17) / 2.7);
    const d = ['Engineering', 'Engineering', 'Sales', 'Engineering', 'Sales'][k % 5];
    const loaner = k % 7 === 3;
    out.push({ n: `${FIRST[k % FIRST.length]} ${LAST[(k * 3) % LAST.length]}`, d: v === 1 ? 'Engineering' : d, t: `${Math.max(day, 9)} Dec, ${String(9 + (k * 5) % 9).padStart(2, '0')}:${String((k * 17) % 60).padStart(2, '0')}`, st: 'done', v, note: loaner ? 'Loaner laptop assigned' : '' });
    k++;
  }
  return out;
}
const M = () => (S.mon = S.mon || { f: 'all', rolled: false, keepSales: true, runs: runs0(), log: [], more: false });
const live = () => (M().v3 ? 3 : M().rolled ? 1 : 2);
function monitorHist() {
  const m = M();
  return [
    ...S.log.map(l => ({ ...l, t: '9 Dec, ' + l.t })),
    { who: 'Priya Sharma', what: 'published version 2 (added Sales, new email format)', t: '18 Dec, 15:02', v: 'Version 2' },
    { who: 'MCP gateway', what: `${idpName()} refused account creation for Riya Sen: address in use`, t: '21 Dec, 11:22', v: 'Version 2' },
    { who: 'MCP gateway', what: `${idpName()} refused account creation for Rohit Menon: address in use`, t: '22 Dec, 10:14', v: 'Version 2' },
    ...m.log
  ];
}
function runLine(r) {
  const who = `<th scope="row">${r.n}<div class="s13 mut" style="font-weight:400">${r.d} · started ${r.t} · v${r.v}</div></th>`;
  if (r.st === 'fail') return `<tr class="rfail">${who}<td><span class="chip red">Failed at “Create account”</span><div class="s13" style="margin-top:4px">${r.mail.split('.')[0][0]}.${r.mail.split('.')[1]}@acme.com already belongs to a disabled account, so ${idpName()} refused it.</div></td>
    <td class="acts">${M().rolled || M().v3 ? `<button class="btn sm" type="button" data-act="retryOne" data-n="${r.n}">Retry</button>` : '<span class="s13 mut">Retry after rollback</span>'}</td></tr>`;
  if (r.st === 'wait') return `<tr>${who}<td><span class="chip amb">Waiting on ${r.who}</span><div class="s13" style="margin-top:4px">Needs to ${r.what} · waiting ${r.since}</div></td>
    <td class="acts"><button class="btn sm" type="button" data-act="remind" data-n="${r.n}">Remind</button><button class="btn sm p" type="button" data-act="approveRun" data-n="${r.n}">Approve</button></td></tr>`;
  return `<tr>${who}<td><span class="chip grn">Completed</span>${r.note ? ` <span class="s13 mut">${r.note}</span>` : ''}</td><td></td></tr>`;
}
function builtStats() {
  const mins = S.tStart && S.tLive ? Math.max(1, Math.round((S.tLive - S.tStart) / 60000)) : 22;
  const fr = S.firstRun || { pass: 5, of: 6 };
  const caught = fr.of - fr.pass;
  return `<div class="card built"><p class="lbl" style="margin:0">How version 1 was built with Pilot</p>
    <div class="bstats">
      <div><span class="bv">${mins} min</span><span class="bl">from description to live</span></div>
      <div><span class="bv">${S.inc.length ? questions().length : 3}</span><span class="bl">questions Pilot asked</span></div>
      <div><span class="bv">${S.edits ?? 1}</span><span class="bl">change${(S.edits ?? 1) === 1 ? '' : 's'} made by chat</span></div>
      <div><span class="bv">${caught}</span><span class="bl">problem${caught === 1 ? '' : 's'} caught in testing, fixed before going live</span></div>
    </div></div>`;
}
function vMonitor() {
  const m = M(), runs = m.runs;
  const cnt = { all: runs.length, done: runs.filter(r => r.st === 'done').length, wait: runs.filter(r => r.st === 'wait').length, fail: runs.filter(r => r.st === 'fail').length };
  const cards = [['all', 'Runs', 'All runs in the last 30 days'], ['done', 'No manual IT work', 'Finished on their own'], ['wait', 'Waiting on approval', 'Someone has to approve'], ['fail', 'Failed', 'Need a retry or a fix']];
  const shown = runs.filter(r => m.f === 'all' || r.st === m.f);
  const limit = m.f === 'all' && !m.more ? 8 : shown.length;
  const head = { all: 'All runs', done: 'Runs that finished with no IT work', wait: 'Runs waiting on an approval', fail: 'Failed runs' }[m.f];
  let banner = '';
  const fixedLive = m.rolled || m.v3;
  if (cnt.fail && !fixedLive) banner = `<div class="pattern col g10"><p class="row" style="gap:8px;flex-wrap:nowrap;align-items:flex-start">${SPARK}<span><strong>Pilot found a pattern:</strong> both failures started with version 2, which changed new emails to first initial plus last name. Those addresses already belong to disabled accounts. Version 1 had no failures in 21 runs.</span></p>
      <div class="row"><button class="btn dng sm" type="button" data-act="rollback">Roll back to version 1</button><button class="btn sm" type="button" data-act="fixDraft">Edit</button></div></div>`;
  else if (cnt.fail && fixedLive) banner = `<div class="pattern ok2 col g10"><p><strong>${m.v3 ? 'Version 3 is live.' : `Version 1 is live again${m.keepSales ? '' : ' for Engineering only'}.`}</strong> New runs use firstname.lastname emails. The ${cnt.fail} failed run${cnt.fail > 1 ? 's' : ''} can now be retried on version ${live()}.</p><div class="row"><button class="btn p sm" type="button" data-act="retryAll">Retry ${cnt.fail} failed run${cnt.fail > 1 ? 's' : ''}</button></div></div>`;
  return `<div class="col g6"><button class="btn ghost sm" type="button" data-act="home" style="align-self:flex-start;padding-left:0">← All workflows</button>
    <div class="row" style="gap:12px;align-items:flex-start">
      <div style="flex:1 1 420px"><h1>New-hire onboarding <span class="tag grn" style="vertical-align:middle">Live</span></h1>
        <p class="mut">Runs when HR submits a new hire in the onboarding form · ${m.rolled && !m.keepSales ? 'Engineering' : 'Engineering and Sales'} · last 30 days</p></div>
      <div class="row" style="gap:8px;position:relative">
        <button class="btn" type="button" data-act="verMenu" aria-expanded="${m.menu ? 'true' : 'false'}">Version ${live()} live ▾</button>
        <button class="btn" type="button" data-act="history">History</button>
        <button class="btn" type="button" data-act="fixDraft">Edit</button>
        ${m.menu ? `<div class="pop col g10" role="menu">${m.v3 ? '<div class="col g4"><div class="row" style="justify-content:space-between"><strong>Version 3</strong><span class="chip grn">Live</span></div><span class="s13 mut">Today · your edits</span></div>' : ''}
          <div class="col g4"><div class="row" style="justify-content:space-between"><strong>Version 2</strong>${m.v3 ? '' : m.rolled ? '<span class="chip">Rolled back</span>' : '<span class="chip grn">Live</span>'}</div><span class="s13 mut">18 Dec · added Sales, new email format · 2 failures in 17 runs</span></div>
          <div class="col g4"><div class="row" style="justify-content:space-between"><strong>Version 1</strong>${m.rolled && !m.v3 ? '<span class="chip grn">Live</span>' : ''}</div><span class="s13 mut">9 Dec · Engineering only · no failures in 21 runs</span>
            ${m.rolled && !m.v3 ? '' : '<button class="btn sm" type="button" data-act="rollback" style="align-self:flex-start">Roll back to version 1</button>'}</div></div>` : ''}
      </div></div></div>
    <div class="kpis">${cards.map(([k, l, sub]) => `<button type="button" class="card kpi fbtn${m.f === k ? ' on' : ''}${k === 'fail' && cnt.fail ? ' red' : ''}" data-act="filter" data-v="${k}" aria-pressed="${m.f === k}"><span class="lbl">${l}</span><span class="kv">${cnt[k]}</span></button>`).join('')}</div>
    ${banner}
    <section class="card" style="overflow:hidden">
      <div class="row" style="padding:12px 16px;border-bottom:1px solid var(--line);justify-content:space-between"><h2>${head} · ${shown.length}</h2>${m.f !== 'all' ? '<button class="btn ghost sm" type="button" data-act="filter" data-v="all">Clear filter</button>' : ''}</div>
      ${shown.length ? `<table class="t stack runs"><thead><tr><th scope="col">New hire</th><th scope="col">Status</th><th scope="col"><span class="vh">Actions</span></th></tr></thead><tbody>${shown.slice(0, limit).map(runLine).join('')}</tbody></table>
        ${limit < shown.length ? `<div style="padding:10px 16px;border-top:1px solid var(--line)"><button class="btn ghost sm" type="button" data-act="moreRuns">Show all ${shown.length} runs</button></div>` : ''}`
      : `<p class="mut" style="padding:16px">Nothing here right now.</p>`}
    </section>
    ${builtStats()}
    ${m.drawer ? `<div class="scrim" data-act="closeDrawer"><aside class="drawer col g12" role="dialog" aria-label="History">
      <div class="row" style="justify-content:space-between"><h2>History</h2><button class="btn ghost sm" type="button" data-act="closeDrawerBtn">Close</button></div>
      <p class="s13 mut">Who prompted, what Pilot generated, what was edited, who approved, and every publish and rollback.</p>
      ${dlButton('monitor')}
      <ul class="audit">${monitorHist().map(l => `<li><strong>${esc(l.who)}</strong> ${esc(l.what)} <span class="mut">· ${l.t}</span></li>`).join('')}</ul></aside></div>` : ''}`;
}

/* ---------- home: every workflow, with analytics ---------- */
function workflows() {
  const m = S.mon, rolled = m?.rolled;
  const onbFail = m ? m.runs.filter(r => r.st === 'fail').length : 2;
  return [
    { id: 'onb', name: 'New-hire onboarding', by: 'Created with Pilot by Priya Sharma', st: 'Live', v: rolled ? 1 : 2, runs: 38, fail: onbFail, mins: 65 },
    { id: 'sw', name: 'Software access request', by: 'Built by Arjun Rao', st: 'Live', v: 4, runs: 112, fail: 2, mins: 20 },
    { id: 'lap', name: 'Laptop replacement', by: 'Created with Pilot by Arjun Rao', st: 'Live', v: 2, runs: 24, fail: 2, mins: 30 },
    { id: 'pw', name: 'Password reset', by: 'Built by Arjun Rao', st: 'Paused', v: 3, runs: 0, fail: 0, mins: 10, note: 'Paused 12 Dec by Arjun Rao' },
    { id: 'off', name: 'Employee offboarding', by: 'Created with Pilot', st: 'Not live', v: null, runs: 0, fail: 0, mins: 0, note: 'Not tested yet' },
    { id: 'ctr', name: 'Contractor extension', by: 'Created with Pilot', st: 'Not live', v: null, runs: 0, fail: 0, mins: 0, note: '1 of 3 questions answered' }
  ];
}
function vHome() {
  const wf = workflows();
  const runs = wf.reduce((n, w) => n + w.runs, 0), fails = wf.reduce((n, w) => n + w.fail, 0);
  const ok = runs ? Math.round((runs - fails) / runs * 1000) / 10 : 0;
  const hours = Math.round(wf.reduce((n, w) => n + (w.runs - w.fail) * w.mins, 0) / 60);
  const max = Math.max(...wf.map(w => w.runs));
  const chip = st => st === 'Live' ? 'grn' : st === 'Paused' ? 'amb' : '';
  return `<div class="row" style="gap:12px;align-items:flex-end">
      <div style="flex:1 1 360px"><h1>Workflows</h1><p class="mut">Last 30 days</p></div>
      <button class="btn p" type="button" data-act="newWf">New workflow</button></div>
    <div class="kpis">
      <div class="card kpi"><p class="lbl">Runs</p><div class="kv">${runs}</div></div>
      <div class="card kpi"><p class="lbl">Finished without IT help</p><div class="kv">${ok}%</div></div>
      <div class="card kpi"><p class="lbl"${fails ? ' style="color:var(--red)"' : ''}>Failed runs to look at</p><div class="kv"${fails ? ' style="color:var(--red)"' : ''}>${fails}</div></div>
      <div class="card kpi"><p class="lbl">IT hours saved</p><div class="kv">${hours}</div></div>
    </div>
    <div class="cols">
      <section class="c-main col g8">
        <div class="card" style="overflow:hidden"><table class="t stack"><thead><tr><th scope="col">Workflow</th><th scope="col">Status</th><th scope="col">Runs</th><th scope="col">Success</th><th scope="col">Hours</th></tr></thead><tbody>
          ${wf.map(w => `<tr${w.id === 'onb' ? ' class="clk" data-act="openWf" data-id="onb" tabindex="0"' : ''}><th scope="row">${w.name}<div class="s13 mut" style="font-weight:400">${w.note || w.by}</div></th>
            <td><span class="chip ${chip(w.st)}">${w.st}${w.v ? ' · v' + w.v : ''}</span></td>
            <td>${w.runs || '–'}</td>
            <td>${w.runs ? `<span${w.fail ? ' style="color:var(--red);font-weight:600"' : ''}>${Math.round((w.runs - w.fail) / w.runs * 100)}%</span>` : '–'}</td>
            <td>${w.runs ? Math.round((w.runs - w.fail) * w.mins / 60) : '–'}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="s13 mut">Sample data. New-hire onboarding opens its runs.</p>
      </section>
      <aside class="c-side col g14">
        <div class="card col g8" style="padding:16px 18px"><h2>Needs a look</h2>
          ${fails ? wf.filter(w => w.fail).map(w => `<div class="row" style="gap:8px;align-items:flex-start;flex-wrap:nowrap"><span class="adot red"></span><span class="s13"><strong>${w.name}:</strong> ${w.fail} failed run${w.fail > 1 ? 's' : ''}${w.id === 'onb' ? ', account step since version 2' : w.id === 'lap' ? ', courier booking timed out' : ', approver left the company'}</span></div>`).join('') : '<p class="s13" style="color:var(--grn)">No failed runs.</p>'}
          <div class="row" style="gap:8px;align-items:flex-start;flex-wrap:nowrap"><span class="adot amb"></span><span class="s13"><strong>Password reset</strong> is paused and has 3 requests waiting.</span></div></div>
      </aside>
    </div>`;
}

/* ---------- render ---------- */
const VIEWS = {
  home: vHome,
  describe: vDescribe,
  thinking: () => vThinking(THINK, 'Building your steps'),
  clarify: vClarify,
  updating: () => vThinking(['Applying your answers to the draft', 'Explaining each step in plain language', 'Checking the permissions each step needs'], 'Updating your steps'),
  review: vReview,
  edit: vEdit,
  test: vTest,
  deploy: vDeploy,
  published: vPublished,
  monitor: vMonitor
};
function render() {
  app.innerHTML = VIEWS[S.view]();
  $('#crumb').innerHTML = S.view === 'home' ? '<b>Workflows</b>' : S.view === 'describe' || S.view === 'thinking' ? 'Workflows / <b>New workflow</b>' : S.view === 'monitor' ? 'Workflows / <b>New-hire onboarding</b> · Live' : 'Workflows / <b>New-hire onboarding</b>';
  if (S.view === 'clarify') clarifyLive();
  if (S.view === 'test') { renderRunTable(); if (!S.run) setTimeout(() => { if (S.view === 'test' && !S.run) startRun(); }, 0); }
  if (S.view === 'thinking') runThinking(THINK, () => { S.view = questions().length ? 'clarify' : 'updating'; render(); });
  if (S.view === 'updating') runThinking(null, () => { S.view = 'review'; render(); });
  demoBar();
  save();
}
function go(v) { S.view = v; render(); window.scrollTo(0, 0); }

/* ---------- demo bar: jump to any milestone, reset ---------- */
let DEMO_MIN = false;
const JUMPS = [['M1', 'describe'], ['M2', 'review'], ['M3', 'test'], ['M4', 'deploy'], ['M5', 'monitor']];
function demoBar() {
  const p = phaseOf(S.view);
  $('#demo').innerHTML = `<button type="button" data-act="reset" title="Clear everything and start the demo again">Reset demo</button>`;
}
/* Jumping ahead fills in what the earlier milestones would have produced */
function fillDefaults(v) {
  const lvl = JUMPS.findIndex(j => j[1] === v);
  if (!S.prompt) S.prompt = EXAMPLE;
  if (!S.inc.length) S.inc = ACTIONS.map(a => a.id);
  if (!S.ans.q3) S.ans.q3 = 'loaner';
  if (!S.log.length) { audit('Priya Sharma', 'described the workflow'); audit('Pilot', `drafted ${S.inc.length} steps, asked ${questions().length} questions`); audit('Priya Sharma', `answered ${questions().length} questions`); }
  if (lvl >= 2) {
    if (!S.lap) S.lap = 'ok';
    if (!S.slackScope) { S.slackScope = true; audit('Priya Sharma', 'approved the Slack permission to add people to channels'); }
    if (!S.ch.cSlack && !S.ch.cExpiry) { S.ch.cSlack = S.ch.cExpiry = true; audit('Priya Sharma', 'applied edit by chat: contractor accounts expire after 30 days, contractors skip Slack'); }
    S.pending = null;
  }
  if (lvl >= 3 && !S.tested) {
    if (!S.ch.fix) { S.ch.fix = 'head'; audit('Priya Sharma', 'applied Pilot’s fix: department head approves when no manager is set'); }
    const res = hires().map(simulate);
    S.run = { state: 'done', results: res, sel: 0, at: nowT() };
    const pass = res.filter(r => r.status === 'pass').length;
    S.tested = pass === res.length; S.lastPass = `${pass} of ${res.length} passed`;
    audit('Test run', `${S.lastPass} after 1 fix`);
  }
  if (lvl >= 4 && !S.published) {
    S.published = { scope: 'Engineering', at: nowT(), note: versionNote(), approval: true };
    audit('Priya Sharma', 'published version 1 to Engineering');
  }
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const act = t.dataset.act;
  if (t.tagName === 'A') e.preventDefault();
  switch (act) {
    case 'example': S.prompt = EXAMPLE; $('#prompt').value = EXAMPLE; $('#understood').innerHTML = understood(); $('#drafterr').innerHTML = ''; $('#prompt').focus(); break;
    case 'addAction': {
      const a = ACTIONS.find(x => x.id === t.dataset.id);
      S.prompt = S.prompt.trim().replace(/[.\s]*$/, '') + '. Also ' + a.add + '.';
      $('#prompt').value = S.prompt; $('#understood').innerHTML = understood(); save(); break;
    }
    case 'addAll': {
      const p = parse(S.prompt), add = ACTIONS.filter(x => !p.found.includes(x.id)).map(x => x.add);
      const base = S.prompt.trim().replace(/[.\s]*$/, '');
      S.prompt = base + (p.trigger ? '. Also ' : '. When HR marks a new hire, ') + add.join(', ') + '.';
      $('#prompt').value = S.prompt; $('#understood').innerHTML = understood(); $('#drafterr').innerHTML = ''; save(); break;
    }
    case 'draft': {
      const p = parse(S.prompt);
      if (!S.prompt.trim()) { $('#drafterr').innerHTML = '<p class="err">Describe the workflow first, or try an example.</p>'; $('#prompt').focus(); break; }
      if (p.offboard) { $('#drafterr').innerHTML = '<p class="err">Describe what should happen when someone joins, then create the workflow.</p>'; break; }
      if (!p.found.length) { $('#drafterr').innerHTML = '<p class="err">Add at least one step above, or try an example.</p>'; break; }
      S.inc = ACTIONS.filter(a => p.found.includes(a.id)).map(a => a.id);
      S.ch.idp = p.found.includes('ad') && p.idp ? p.idp : '';
      S.tStart = Date.now();
      S.log = []; audit('Priya Sharma', 'described the workflow');
      audit('Pilot', `drafted ${S.inc.length} steps, asked ${questions().length} questions`);
      go('thinking'); break;
    }
    case 'useSuggestions': S.ans = { ...S.ans, eng: 'mbp14', sales: 't14', other: 'e14', q2: 'mgrmgr', q3: 'loaner' }; render(); break;
    case 'updateDraft': if (answered() === questions().length) { audit('Priya Sharma', `answered ${questions().length} questions`); go('updating'); } break;
    case 'go': go(t.dataset.v); break;
    case 'lapWeek': S.lap = 'week'; audit('Priya Sharma', 'set laptops to be reserved one week before joining'); render(); toast('Laptops are now reserved one week before the joining date.'); break;
    case 'lapOk': S.lap = 'ok'; audit('Priya Sharma', 'confirmed laptops are reserved when the form arrives'); render(); break;
    case 'scopeReq': modal(`<h2>Let this step add people to Slack channels?</h2>
        <div class="col g8 s13"><div class="srcrow"><span class="mut">Connection</span><span>Slack (acme.slack.com)</span></div>
        <div class="srcrow"><span class="mut">Permission to add</span><span class="chip blu" title="Slack permission: channels:manage">Add people to channels</span></div>
        <div class="srcrow"><span class="mut">Used by</span><span>New-hire onboarding, step “Add to Slack”</span></div>
        <div class="srcrow"><span class="mut">Why</span><span style="text-align:right">Adds the hire to #general and their department channel</span></div></div>
        <p class="note">You’re an MCP gateway admin, so you can grant this yourself. The workflow can use this permission only for this step, and the grant is recorded in the audit log.</p>
        <div class="row"><button class="btn p" type="button" data-act="scopeOk">Grant permission</button><button class="btn" type="button" data-act="closeModal">Cancel</button></div>`); break;
    case 'scopeOk': S.slackScope = true; closeModal(); audit('Priya Sharma', 'approved the Slack permission to add people to channels'); render(); toast('Slack can now add new hires to channels for this workflow.'); break;
    case 'runTests': if (!attention().length) go('test'); break;
    case 'say': interpret(t.dataset.t); render(); { const a = $('#ask'); if (a) a.focus(); } break;
    case 'jiraReq': { const nm = t.dataset.v || 'Jira'; S.pending = { jira: nm }; pilotSay(`I’ve proposed a new step that raises a “${nm} access” request from your service catalog. Review it on the right.`); render(); break; }
    case 'connReq': {
      const d = IDPS[t.dataset.k];
      modal(`<h2>Connect ${d.name}?</h2>
        <p class="s13">This adds ${d.name} to MCP gateway as a connection that workflows can use. Pilot asks only for what the account step needs.</p>
        <div class="col g8 s13">${d.scopes.map((sc, i) => `<div class="srcrow"><span>Allowed to: ${sc}</span><span class="chip blu" title="${esc(d.tech[i])}">Requested</span></div>`).join('')}</div>
        <p class="note">In the real product you’d sign in to ${d.name} as an admin here. In this prototype, it connects straight away.</p>
        <div class="row"><button class="btn p" type="button" data-act="connOk" data-k="${t.dataset.k}">Connect ${d.name}</button><button class="btn" type="button" data-act="closeModal">Cancel</button></div>`);
      break;
    }
    case 'connOk': { const k = t.dataset.k; S.conn[k] = true; closeModal(); audit('Priya Sharma', `connected ${IDPS[k].name} in MCP gateway with 2 permissions`); render(); toast(`${IDPS[k].name} connected. The account step can run now.`); break; }
    case 'toStep': { const el = document.getElementById('step-' + t.dataset.sid); if (el) { el.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } break; }
    case 'applyEdit': {
      const p = S.pending; if (!p) break;
      const what = [p.cExpiry && 'contractor accounts expire after 30 days', p.cSlack && 'contractors skip Slack', p.jira && `added a ${p.jira} access request`, p.reminder && 'added a day 1 reminder', p.idp && `account now created in ${IDPS[p.idp].name}`, p.off && `removed the ${p.off[p.off.length - 1] === 'approve' ? 'approval' : p.off[p.off.length - 1]} step`].filter(Boolean);
      S.undo = S.undo || [];
      S.undo.push({ ch: JSON.parse(JSON.stringify(S.ch)), tested: S.tested, run: S.run, what: what.join(', ') });
      Object.entries(p).forEach(([k, v]) => { if (v) S.ch[k] = v; });
      S.pending = null; S.tested = false; S.run = null; S.edits = (S.edits || 0) + 1;
      audit('Priya Sharma', 'applied edit by chat: ' + what.join(', '));
      pilotSay(`Done. I applied ${what.length} change${what.length > 1 ? 's' : ''} and reset the test status, so the steps need a new test run.`, 'applied');
      S.chat[S.chat.length - 1].u = S.undo.length - 1;
      render(); toast('Changes applied. Test status reset.'); break;
    }
    case 'selRow': S.run.sel = +t.dataset.i; render(); { const r = document.querySelector(`tr[data-i="${t.dataset.i}"]`); if (r) r.focus(); } break;
    case 'applyFix': case 'fixWith': {
      S.ch.fix = act === 'fixWith' ? t.dataset.v : 'head'; S.tested = false;
      audit('Priya Sharma', S.ch.fix === 'head' ? 'applied Pilot’s fix: department head approves when no manager is set' : 'set the IT lead to approve when no manager is set');
      toast('Fix applied to the approval step. Re-running every test.'); startRun(); break;
    }
    case 'fixWithPilot': {
      const i = S.run.results.findIndex(r => r.status === 'fail');
      S.run.sel = i; render();
      const fx = document.querySelector('.fixbox'); if (fx) { fx.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); fx.classList.add('flash'); const b = fx.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
      break;
    }
    case 'otherApprover': $('#otherBox').hidden = false; break;
    case 'rerun': startRun(); break;
    case 'addHire': addHireForm(); break;
    case 'addMore': S.moreAdded = true; S.hires = [...hires(), ...MORE_HIRES.map(h => ({ ...h }))]; audit('Priya Sharma', 'added 2 test cases Pilot suggested: rehire, joining date already passed'); toast('2 cases added. Re-running every test.'); startRun(); break;
    case 'toDeploy': go('deploy'); break;
    case 'rmEditor': D().editors = D().editors.filter(x => x !== t.dataset.v); render(); break;
    case 'publish': {
      const d = D();
      modal(`<h2>Publish version ${S.editV || 1} to ${esc(scopeLabel())}?</h2>
        <ul class="s13" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px">
          <li>${d.scope === 'all' ? `Runs for every new hire, about ${HIRES_ALL} a month, with no staged rollout.` : `Runs for about ${hiresPm()} new hire${hiresPm() > 1 ? 's' : ''} a month in ${esc(scopeLabel())}. Nobody else is affected.`}</li>
          <li>Can do only what the approved permissions allow, enforced by MCP gateway.</li>
          <li>${d.approval ? `The IT lead approves each ${idpName()} account at run time.` : `${idpName()} accounts are created without a run-time approval.`}</li>
          <li>${S.lastPass}, tested today at ${S.run?.at || nowT()}.</li></ul>
        <div class="row"><button class="btn p" type="button" data-act="publishOk">Publish to ${esc(scopeLabel())}</button><button class="btn" type="button" data-act="closeModal">Cancel</button></div>`);
      break;
    }
    case 'publishOk': {
      const d = D(), note = d.note ?? versionNote();
      closeModal();
      S.published = { scope: scopeLabel(), at: nowT(), note, approval: d.approval };
      if (S.tStart && !S.tLive) S.tLive = Date.now();
      audit('Priya Sharma', `published version ${S.editV || 1} to ${scopeLabel()}${d.scope === 'all' ? ', skipping the staged rollout' : ''}${d.approval ? '' : ', with run-time approval off'}${d.publish === 'two' ? ' (two-person check on)' : ''}`);
      if (S.editV) { const m = M(); m.v3 = true; m.rolled = false; m.log.push({ v: 'Version 3', who: 'Priya Sharma', what: `published version 3 to ${scopeLabel()}`, t: 'today, ' + nowT() }); }
      go('published'); toast(`Version ${S.editV || 1} is live.`); break;
    }
    case 'toMonitor': go('monitor'); break;
    case 'dlAudit': {
      if (!DL) break;
      DL.save({ filename: 'new-hire-onboarding-audit-trail.csv', data: auditCsv(t.dataset.src) })
        .then(() => toast('Audit trail saved as a CSV file.'))
        .catch(err => toast(err && err.code === 'declined' ? 'Download cancelled.' : 'The download didn’t work here. Use Copy instead.'));
      break;
    }
    case 'copyAudit': {
      const txt = auditCsv(t.dataset.src);
      (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast('Audit trail copied as CSV. Paste it into a spreadsheet.')).catch(() => toast('Copy didn’t work in this view.'));
      break;
    }
    case 'home': go('home'); break;
    case 'demoToggle': DEMO_MIN = !DEMO_MIN; demoBar(); break;
    case 'newWf': { const keep = { mon: S.mon }; S = { ...fresh(), ...keep }; go('describe'); break; }
    case 'openWf': {
      if (t.dataset.id === 'onb') { fillDefaults('monitor'); go('monitor'); }
      break;
    }
    case 'filter': { const m = M(); m.f = t.dataset.v; m.more = false; m.menu = false; render(); break; }
    case 'moreRuns': M().more = true; render(); break;
    case 'verMenu': M().menu = !M().menu; render(); break;
    case 'history': { const m = M(); m.drawer = true; m.menu = false; render(); break; }
    case 'closeDrawer': if (e.target === t) { M().drawer = false; render(); } break;
    case 'closeDrawerBtn': M().drawer = false; render(); break;
    case 'remind': { const r = M().runs.find(x => x.n === t.dataset.n); M().log.push({ v: 'Version ' + live(), who: 'Priya Sharma', what: `reminded ${r.who} about ${r.n}`, t: 'today, ' + nowT() }); toast(`Reminder sent to ${r.who.split(' (')[0]} in Helix and Slack.`); break; }
    case 'approveRun': {
      const r = M().runs.find(x => x.n === t.dataset.n);
      r.st = 'done'; r.note = `Approved by Priya Sharma for ${r.who.split(' (')[0]}`;
      M().log.push({ v: 'Version ' + live(), who: 'Priya Sharma', what: `approved on behalf of ${r.who} for ${r.n}`, t: 'today, ' + nowT() });
      render(); toast(`Approved. ${r.n}’s run is moving again.`); break;
    }
    case 'retryOne': case 'retryAll': {
      const m = M();
      if (!m.rolled && !m.v3) break;
      const list = m.runs.filter(r => r.st === 'fail' && (act === 'retryAll' || r.n === t.dataset.n));
      const lv = live();
      list.forEach(r => { r.st = 'done'; r.note = `Retried on version ${lv} as ${r.mail}@acme.com`; r.v = lv; });
      m.log.push({ v: 'Version ' + lv, who: 'Priya Sharma', what: `retried ${list.map(r => r.n).join(' and ')} on version ${lv}; completed`, t: 'today, ' + nowT() });
      render(); toast(list.length > 1 ? `Both runs completed on version ${lv}.` : `${list[0].n}’s run completed on version ${lv}.`); break;
    }
    case 'fixDraft': {
      const m = M(); m.menu = false; m.drawer = false;
      S.editV = 3; S.tested = false; S.run = null; S.pending = null; S.chat = [];
      audit('Priya Sharma', `started editing version 3 (version ${live()} stays live)`);
      go('review'); break;
    }
    case 'rollback': {
      const m = M();
      modal(`<h2>Roll back to version 1?</h2>
        <p class="s13">New runs use version 1 from the next run, with firstname.lastname emails. It had 0 failures in 21 runs. Runs already in progress finish on version 2.</p>
        <label class="opt s13" style="align-items:flex-start"><input type="checkbox" id="keepSales"${m.keepSales ? ' checked' : ''} style="margin-top:3px"><span><strong>Keep Sales in scope.</strong> Version 1 only ran for Engineering. Unticked, Sales hires go back to manual onboarding until you publish a fix.</span></label>
        <div class="row"><button class="btn dng" type="button" data-act="rollbackOk">Roll back to version 1</button><button class="btn" type="button" data-act="closeModal">Cancel</button></div>`);
      break;
    }
    case 'rollbackOk': {
      const m = M(); m.keepSales = $('#keepSales').checked; m.rolled = true; m.v3 = false; m.menu = false; closeModal();
      m.log.push({ v: 'Version 1', who: 'Priya Sharma', what: `rolled back to version 1${m.keepSales ? ', keeping Sales in scope' : ', Engineering only'}`, t: 'today, ' + nowT() });
      render(); toast('Rolled back. The next run uses version 1.'); break;
    }
    case 'undoEdit': {
      const u = S.undo?.pop(); if (!u) break;
      const msg = S.chat.slice().reverse().find(m => m.extra === 'applied' && !m.undone); if (msg) msg.undone = true;
      S.ch = u.ch; S.tested = u.tested; S.run = u.run; S.pending = null; S.edits = Math.max(0, (S.edits || 1) - 1);
      audit('Priya Sharma', 'undid edit by chat: ' + u.what);
      pilotSay(`Undone. I took back this change: ${u.what.replace(/, ([^,]*)$/, ' and $1')}. The steps are back to how they were before it.`);
      render(); toast('Change undone.'); break;
    }
    case 'discardEdit': S.pending = null; pilotSay('Discarded. Nothing changed.'); render(); break;
    case 'jump': {
      const v = t.dataset.v;
      if (v === 'describe') { go('describe'); break; }
      fillDefaults(v); go(v); break;
    }
    case 'reset': S = fresh(); closeModal(); go('home'); toast('Started over.'); break;
    case 'closeModal': closeModal(); break;
    case 'closeModalBg': if (e.target === t) closeModal(); break;
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'vnote') { D().note = e.target.value; save(); }
  if (e.target.id === 'ask') { const b = $('#sendBtn'); if (b) b.disabled = !e.target.value.trim(); }
  if (e.target.id === 'prompt') { S.prompt = e.target.value; $('#understood').innerHTML = understood(); $('#drafterr').innerHTML = ''; save(); }
});
document.addEventListener('change', e => {
  const dk = e.target.dataset.dep;
  if (dk) {
    const d = D(), el = e.target;
    if (dk === 'approval') d.approval = el.checked;
    else if (dk === 'allOk') d.allOk = el.checked;
    else if (dk === 'addEditor') { if (el.value) d.editors.push(el.value); }
    else d[dk] = el.value;
    render(); const back = document.querySelector(`[data-dep="${dk}"]`); if (back && dk !== 'addEditor') back.focus();
    return;
  }
  const k = e.target.dataset.ans; if (!k) return;
  S.ans[k] = e.target.value;
  const affects = { eng: 'laptop', sales: 'laptop', other: 'laptop', q3: 'laptop', q2: 'approve', notify: 'approve' }[k];
  clarifyLive(affects); save();
});
document.addEventListener('submit', e => {
  if (e.target.id === 'hireForm') {
    e.preventDefault();
    const name = $('#hName').value.trim() || 'Test hire';
    const h = { name, dept: $('#hDept').value, office: 'Bengaluru', type: $('#hType').value, mgr: $('#hMgr').value, oos: $('#hOos').checked, emailTaken: $('#hDup').checked };
    const cases = [!h.mgr && 'No manager on record', h.oos && 'Laptop out of stock', h.emailTaken && 'Email already taken'].filter(Boolean);
    h.edge = cases.length > 0;
    h.case = cases.length ? cases.join(', ') : `${h.type}, standard`;
    S.hires = [...hires(), h]; closeModal();
    audit('Priya Sharma', `added test hire ${name}`); toast(`${name} added. Re-running every test.`); startRun();
    return;
  }
  if (e.target.id !== 'askForm') return;
  e.preventDefault();
  const v = $('#ask').value.trim(); if (!v) return;
  interpret(v); render(); $('#ask').focus();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#layer').innerHTML) closeModal();
  else if (e.key === 'Escape' && S.mon && (S.mon.drawer || S.mon.menu)) { S.mon.drawer = false; S.mon.menu = false; render(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-act=selRow], tr[data-act=openWf]')) { e.preventDefault(); e.target.click(); }
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target.id === 'prompt') $('#draftBtn').click();
});

/* ---------- keep state across a republish ---------- */
function __state() { return S; } // read by automated checks only
function save() { try { window.claude?.hot?.snapshot?.(() => S); } catch (_) {} }
function start(d) {
  if (d && d.view) { S = { ...fresh(), ...d, ans: { ...fresh().ans, ...(d.ans || {}) } }; if (S.view === 'thinking' || S.view === 'updating') S.view = S.view === 'thinking' ? 'describe' : 'clarify'; if (S.run && S.run.state === 'running') S.run = null; }
  render();
}
try { window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {}); } catch (_) { start({}); }
}
