import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.js?v=2';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (id) => document.getElementById(id);
const form = $('report');
const message = $('message');
const list = $('reports');
const VOTED_KEY = 'scam-check-voted';

// Common warning signs, checked as you type. Each is a pattern and a short label.
const SIGNS = [
  [/\b(urgent|immediately|within \d+ ?(hours?|hrs?|minutes?)|today only|final (notice|warning)|act now)\b/i, 'Rushes you'],
  [/(https?:\/\/|www\.|bit\.ly|tinyurl|\b[a-z0-9-]+\.(xyz|top|click|link|info|online|site)\b)/i, 'Has a link'],
  [/\b(gift ?cards?|itunes|steam card|crypto|bitcoin|usdt|wire transfer|western union)\b/i, 'Odd way to pay'],
  [/\b(password|pin|one[- ]time (code|passcode)|otp|verification code|card (number|details)|sort code|cvv)\b/i, 'Asks for codes or details'],
  [/\b(you('ve| have)? won|winner|prize|lottery|claim your|free (iphone|gift|money))\b/i, 'Too good to be true'],
  [/\b(parcel|package|delivery|redeliver|customs fee|on hold)\b/i, 'Parcel fee trick'],
  [/\b(account (has been |is )?(suspended|locked|blocked|closed)|unusual (activity|sign[- ]in)|verify your (account|identity))\b/i, 'Account scare'],
  [/\b(hi mum|hi dad|new (number|phone)|lost my phone)\b/i, '"Hi Mum" new-number scam'],
  [/\b(hmrc|tax refund|irs|council tax rebate|energy rebate)\b/i, 'Fake refund'],
  [/[£$€]\s?\d/, 'Mentions money'],
];

const CHANNEL = { text: 'Text', email: 'Email', call: 'Call', social: 'Social', other: 'Other' };

function warningSigns(text) {
  return SIGNS.filter(([re]) => re.test(text)).map(([, label]) => label);
}

function showFlags() {
  const signs = warningSigns(message.value);
  $('flags').replaceChildren(
    ...signs.map((s) => Object.assign(document.createElement('span'), { className: 'flag', textContent: `⚠ ${s}` })),
  );
}
message.addEventListener('input', showFlags);

function voted() {
  try {
    return new Set(JSON.parse(localStorage.getItem(VOTED_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}
function markVoted(id) {
  const ids = voted().add(id);
  localStorage.setItem(VOTED_KEY, JSON.stringify([...ids]));
}

function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

function verdict(r) {
  const total = r.scam_votes + r.legit_votes;
  if (total === 0) return ['unsure', 'No votes yet'];
  if (r.scam_votes > r.legit_votes) return ['scam', `Likely scam · ${Math.round((100 * r.scam_votes) / total)}%`];
  if (r.legit_votes > r.scam_votes) return ['legit', `Looks legit · ${Math.round((100 * r.legit_votes) / total)}%`];
  return ['unsure', 'Split vote'];
}

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const rows = new Map();

function render(r, isNew = false) {
  const [kind, label] = verdict(r);
  const total = r.scam_votes + r.legit_votes;
  const done = voted().has(r.id);
  const signs = warningSigns(r.message);

  const scamBtn = el('button', { type: 'button', className: 'scam', textContent: `🚩 Scam (${r.scam_votes})`, disabled: done });
  const legitBtn = el('button', { type: 'button', className: 'legit', textContent: `✅ Legit (${r.legit_votes})`, disabled: done });
  scamBtn.onclick = () => castVote(r.id, true);
  legitBtn.onclick = () => castVote(r.id, false);

  const bar = el('div', { className: 'bar' }, [el('span')]);
  bar.firstChild.style.width = total ? `${(100 * r.scam_votes) / total}%` : '0%';
  bar.hidden = total === 0;

  const item = el('li', { className: `report${isNew ? ' new' : ''}` }, [
    el('div', { className: 'meta' }, [
      el('span', { className: `verdict ${kind}`, textContent: label }),
      el('span', { textContent: `${CHANNEL[r.channel] ?? 'Other'} · ${timeAgo(r.created_at)}` }),
    ]),
    el('p', { className: 'text', textContent: r.message }),
    el('div', { className: 'flags' }, signs.map((s) => el('span', { className: 'flag', textContent: `⚠ ${s}` }))),
    bar,
    el('div', { className: 'votes' }, [scamBtn, legitBtn]),
  ]);

  const old = rows.get(r.id);
  if (old) old.el.replaceWith(item);
  else list.prepend(item);
  rows.set(r.id, { data: r, el: item });
  $('empty').hidden = rows.size > 0;
}

async function castVote(id, isScam) {
  if (voted().has(id)) return;
  markVoted(id);
  const row = rows.get(id);
  if (row) {
    const r = { ...row.data };
    if (isScam) r.scam_votes += 1;
    else r.legit_votes += 1;
    render(r);
  }
  const { error } = await supabase.rpc('scam_vote', { report_id: id, is_scam: isScam });
  if (error) showError('Your vote did not go through. Try again.');
}

function showError(text) {
  const box = $('error');
  box.textContent = text;
  box.hidden = !text;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = message.value.trim();
  if (text.length < 5) return showError('Paste the message you got (at least a few words).');
  showError('');
  $('submit').disabled = true;
  const { data, error } = await supabase
    .from('scam_reports')
    .insert({ message: text, channel: $('channel').value })
    .select()
    .single();
  $('submit').disabled = false;
  if (error) return showError('Could not post that. Check your connection and try again.');
  render(data, true);
  message.value = '';
  showFlags();
});

async function load() {
  const { data, error } = await supabase
    .from('scam_reports')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) {
    showError('Could not load reports. Refresh to try again.');
    return;
  }
  data.forEach((r) => render(r));
  $('empty').hidden = data.length > 0;

  supabase
    .channel('scam_reports')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'scam_reports' }, ({ eventType, new: r }) => {
      if (eventType === 'INSERT' || eventType === 'UPDATE') render(r, eventType === 'INSERT' && !rows.has(r.id));
    })
    .subscribe((status) => {
      $('live').hidden = status !== 'SUBSCRIBED';
    });
}

load();
