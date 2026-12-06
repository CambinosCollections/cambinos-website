const API_ORIGIN = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  ? 'http://localhost:4000'
  : 'https://api.cambinoscollections.com';
const receiptStatus = document.getElementById('storeReceiptStatus');

const grid = document.getElementById('storeGrid');
const empty = document.getElementById('storeEmpty');
const errorPanel = document.getElementById('storeError');
const filters = document.getElementById('storeFilters');
const status = document.getElementById('storeStatus');
const search = document.getElementById('storeSearch');
const catalogSummary = document.getElementById('storeCatalogSummary');
const setFilter = document.getElementById('storeSetFilter');
const typeFilter = document.getElementById('storeTypeFilter');
const sortSelect = document.getElementById('storeSort');
const clearFilters = document.getElementById('storeClearFilters');
const resultsSummary = document.getElementById('storeResultsSummary');
const retry = document.getElementById('storeRetry');
const launchForm = document.getElementById('storeLaunchForm');
const launchSubmit = document.getElementById('storeLaunchSubmit');
const launchMessage = document.getElementById('storeLaunchMessage');
const launchSuccess = document.getElementById('storeLaunchSuccess');
const CART_KEY = 'cambinos-official-store-cart-v1';
const CHECKOUT_SNAPSHOT_KEY = 'cambinos-checkout-snapshot-v1';
const RECEIPT_SESSION_KEY = 'cambinos-checkout-return-v1';
const CATALOGS = [
  { key: 'all', label: 'All inventory' },
  { key: 'pokemon', label: 'Pokémon', match: /pok[eé]mon|pokemon tcg/ },
  { key: 'magic', label: 'Magic', match: /magic:?(?: the)? gathering|\bmtg\b|scryfall/ },
  { key: 'yu_gi_oh', label: 'Yu-Gi-Oh!', match: /yu[- ]?gi[- ]?oh|yugioh/ },
  { key: 'lorcana', label: 'Lorcana', match: /lorcana/ },
  { key: 'one_piece', label: 'One Piece', match: /one piece|optcg/ },
  { key: 'sports', label: 'Sports', match: /sports? cards?|baseball|football|basketball|hockey|soccer|\bmlb\b|\bnfl\b|\bnba\b|\bnhl\b|topps|bowman|panini|donruss|upper deck/ },
  { key: 'digimon', label: 'Digimon', match: /digimon/ },
  { key: 'gundam', label: 'Gundam', match: /gundam/ },
  { key: 'riftbound', label: 'Riftbound', match: /riftbound/ },
  { key: 'dragon_ball', label: 'Dragon Ball FW', match: /dragon ball|fusion world/ },
  { key: 'invincible', label: 'Invincible', match: /invincible/ },
  { key: 'other', label: 'Other collectibles' },
];
const CATALOG_MATCH_ORDER = ['pokemon', 'magic', 'yu_gi_oh', 'lorcana', 'one_piece', 'digimon', 'gundam', 'riftbound', 'dragon_ball', 'invincible', 'sports'];
let inventory = [];
let activeCatalog = 'all';
let receiptMessage = '';
// A return URL is not proof of payment. Preserve the cart until an order is
// confirmed by the server; Stripe webhooks remain the payment authority.

function readCart() {
  try {
    const value = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    if (!Array.isArray(value)) return [];
    return value
      .filter((item) => typeof item?.listingId === 'string' && Number.isInteger(item?.quantity) && item.quantity > 0)
      .map((item) => ({ listingId: item.listingId, quantity: Math.min(99, item.quantity) }));
  } catch (_error) {
    return [];
  }
}

function money(value, currency = 'USD') {
  if (value === null) return 'Price not posted';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value));
}

// Older catalog rows don't distinguish a lot total from a per-copy amount.
function listingNeedsPriceReview(listing) {
  return listing.quantity !== 1 || listing.listingKind === 'bulk_same_item';
}

function listingDisplayPrice(listing) {
  return listingNeedsPriceReview(listing) ? 'Price pending review' : money(listing.price, listing.currency);
}

function listingSortPrice(listing) {
  return listingNeedsPriceReview(listing) ? null : listing.price;
}

function label(value) {
  return String(value || 'Collectible').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function listingSearchText(listing) {
  return [
    listing.title,
    listing.description,
    listing.bundleName,
    ...(listing.includedCards || []).map(card => [card.name, card.setName, card.itemNumber, card.edition].filter(Boolean).join(' ')),
    listing.product?.name,
    listing.product?.category,
    listing.product?.productType,
    listing.product?.manufacturer,
    listing.product?.series,
    listing.product?.setName,
    listing.product?.setCode,
    listing.product?.itemNumber,
    listing.product?.edition,
  ].filter(Boolean).join(' ').toLowerCase();
}

function listingCatalogKey(listing) {
  const text = listingSearchText(listing);
  // Match the manufacturer field, not a character name such as Leafeon.
  // An explicitly identified TCG still takes precedence over sports branding.
  const tcg = CATALOG_MATCH_ORDER.filter(key => key !== 'sports').map(key => CATALOGS.find(catalog => catalog.key === key)).find(catalog => catalog?.match?.test(text));
  if (tcg) return tcg.key;
  if (/^(?:leaf(?: trading cards)?|wild[\s-]*card(?: trading cards)?)$/i.test(String(listing.product?.manufacturer || '').trim())) return 'sports';
  return CATALOG_MATCH_ORDER.map((key) => CATALOGS.find((catalog) => catalog.key === key)).find((catalog) => catalog?.match?.test(text))?.key || 'other';
}

function catalogLabel(key) {
  return CATALOGS.find((catalog) => catalog.key === key)?.label || 'Other collectibles';
}

function listingProductType(listing) {
  if (listing.product?.isSealed) return 'sealed';
  if (['team_set', 'complete_set', 'master_set', 'card_collection', 'binder'].includes(listing.listingKind)) return 'collection';
  return 'single';
}

function productCard(listing) {
  const card = element('article', 'store-card');
  const visual = element('div', 'store-card-visual');
  const imageUrl = listing.product?.thumbnailUrl || listing.product?.imageUrl;
  if (imageUrl) {
    const image = document.createElement('img');
    image.src = imageUrl;
    image.alt = listing.product?.name || listing.title;
    image.loading = 'lazy';
    visual.append(image);
  } else {
    visual.append(element('span', 'store-card-placeholder', '𝕮𝕮'));
  }
  const badge = element('span', 'store-card-badge', listing.product?.isSealed ? 'Sealed' : label(listing.listingKind));
  visual.append(badge);

  const body = element('div', 'store-card-body');
  body.append(element('p', 'store-card-category', `${catalogLabel(listingCatalogKey(listing))} · ${listing.product?.category || 'Collectible'}`));
  body.append(element('h3', '', listing.title));
  const details = [listing.product?.setName, listing.product?.itemNumber ? `#${listing.product.itemNumber}` : null, listing.product?.edition].filter(Boolean).join(' · ');
  if (details) body.append(element('p', 'store-card-details', details));
  if (listing.description) body.append(element('p', 'store-card-description', listing.description));
  if (listing.includedCards?.length) {
    const contents = element('details', 'store-card-details');
    contents.append(element('summary', '', `Included cards (${listing.includedCards.length}) · seller selected`));
    listing.includedCards.forEach(item => contents.append(element('p', '', `${item.quantity} × ${[item.name, item.setName, item.itemNumber ? `#${item.itemNumber}` : '', item.edition].filter(Boolean).join(' · ')}`)));
    body.append(contents);
  }

  const footer = element('div', 'store-card-footer');
  const price = element('div', 'store-card-price');
  price.append(element('strong', '', listingDisplayPrice(listing)));
  if (listing.includedCards?.length || listing.includedTotalItems || /set|collection/i.test(listing.listingKind || '')) {
    price.append(element('span', '', 'Set availability not confirmed'));
  }
  const detailsButton = element('button', 'button button-secondary', 'Details');
  detailsButton.type = 'button';
  detailsButton.setAttribute('aria-label', `View details for ${listing.title}`);
  detailsButton.addEventListener('click', () => showProductDetails(listing, detailsButton));
  footer.append(price, detailsButton);
  body.append(footer);
  card.append(visual, body);
  return card;
}

async function verifyCheckoutReturn() {
  const params = new URLSearchParams(location.search);
  let sessionId = params.get('session_id');
  try {
    if (sessionId) sessionStorage.setItem(RECEIPT_SESSION_KEY, sessionId);
    else sessionId = sessionStorage.getItem(RECEIPT_SESSION_KEY);
  } catch { /* Private browsing can restrict session storage. */ }
  if (!sessionId || !/^cs_[a-zA-Z0-9_]{4,240}$/.test(sessionId)) return;
  receiptStatus.hidden = false;
  // Remove the receipt capability from the address bar and copied links.
  params.delete('session_id');
  history.replaceState(null, '', location.pathname + (params.size ? '?' + params.toString() : '') + location.hash);
  receiptMessage = 'Checking your payment securely. Please do not place this order again yet.';
  receiptStatus.textContent = receiptMessage;
  try {
    const response = await fetch(`${API_ORIGIN}/api/storefront/checkout/receipt`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      cache: 'no-store', signal: AbortSignal.timeout(15000), body: JSON.stringify({ sessionId }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error('unverified');
    if (payload.data?.status === 'paid') {
      receiptMessage = 'Payment confirmed. Thank you! Cambinos has reserved your purchased cards for fulfillment.';
      try {
        const snapshot = JSON.parse(sessionStorage.getItem(CHECKOUT_SNAPSHOT_KEY) || 'null');
        if (snapshot?.orderId === payload.data.orderId && Array.isArray(snapshot.items)) {
          const purchased = new Map(snapshot.items.map(item => [item.listingId, item.quantity]));
          const cart = readCart().map(item => ({ ...item, quantity: Math.max(0, item.quantity - (purchased.get(item.listingId) || 0)) })).filter(item => item.quantity > 0);
          localStorage.setItem(CART_KEY, JSON.stringify(cart));
          sessionStorage.removeItem(CHECKOUT_SNAPSHOT_KEY);
        }
        sessionStorage.removeItem(RECEIPT_SESSION_KEY);
      } catch { /* Never turn a confirmed payment into a failure because storage is unavailable. */ }
    } else if (payload.data?.status === 'expired') {
      receiptMessage = 'This checkout expired without payment. Your saved cart can be reviewed again.';
      try { sessionStorage.removeItem(RECEIPT_SESSION_KEY); } catch { /* Optional storage. */ }
    } else {
      receiptMessage = 'Payment is still pending. Refresh this page to check again; do not pay twice.';
    }
  } catch {
    receiptMessage = 'We could not verify payment yet. Check your Stripe confirmation or contact support before paying again.';
  }
  receiptStatus.textContent = receiptMessage;
}

function renderFilters() {
  filters.replaceChildren(...CATALOGS.map((catalog) => {
    const count = catalog.key === 'all' ? inventory.length : inventory.filter((listing) => listingCatalogKey(listing) === catalog.key).length;
    const button = element('button', `store-filter${catalog.key === activeCatalog ? ' is-active' : ''}`, `${catalog.label} ${count}`);
    button.type = 'button';
    button.role = 'tab';
    button.setAttribute('aria-selected', String(catalog.key === activeCatalog));
    button.addEventListener('click', () => {
      activeCatalog = catalog.key;
      setFilter.value = 'All';
      renderFilters();
      renderSetOptions();
      renderInventory();
    });
    return button;
  }));
}

function inventoryForActiveCatalog() {
  return activeCatalog === 'all' ? inventory : inventory.filter((listing) => listingCatalogKey(listing) === activeCatalog);
}

function renderSetOptions() {
  const current = setFilter.value;
  const sets = [...new Set(inventoryForActiveCatalog().map((listing) => listing.product?.setName).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' }));
  const options = [element('option', '', 'All sets'), ...sets.map((setName) => element('option', '', setName))];
  options[0].value = 'All';
  sets.forEach((setName, index) => { options[index + 1].value = setName; });
  setFilter.replaceChildren(...options);
  setFilter.value = sets.includes(current) ? current : 'All';
  const selectedCatalog = catalogLabel(activeCatalog);
  catalogSummary.textContent = activeCatalog === 'all' ? 'Loaded listings' : `Loaded ${selectedCatalog} listings`;
}

function renderInventory() {
  const query = search.value.trim().toLowerCase();
  const selectedSet = setFilter.value;
  const selectedType = typeFilter.value;
  const visible = inventoryForActiveCatalog().filter((listing) => {
    if (selectedSet !== 'All' && listing.product?.setName !== selectedSet) return false;
    if (selectedType !== 'All' && listingProductType(listing) !== selectedType) return false;
    return !query || listingSearchText(listing).includes(query);
  }).sort((left, right) => {
    if (sortSelect.value.startsWith('price-')) {
      const leftPrice = listingSortPrice(left);
      const rightPrice = listingSortPrice(right);
      if ((leftPrice === null) !== (rightPrice === null)) return leftPrice === null ? 1 : -1;
      if (leftPrice !== null && rightPrice !== null) {
        return sortSelect.value === 'price-low' ? Number(leftPrice) - Number(rightPrice) : Number(rightPrice) - Number(leftPrice);
      }
    }
    if (sortSelect.value === 'name') return left.title.localeCompare(right.title, undefined, { numeric: true, sensitivity: 'base' });
    return String(right.publishedAt || '').localeCompare(String(left.publishedAt || ''));
  });
  grid.replaceChildren(...visible.map(productCard));
  empty.hidden = loading || !hasLoaded || inventory.length > 0;
  resultsSummary.textContent = `${visible.length} ${visible.length === 1 ? 'listing' : 'listings'} shown${activeCatalog === 'all' ? '' : ` in ${catalogLabel(activeCatalog)}`}`;
  if (!visible.length && inventory.length) {
    grid.append(element('p', 'store-no-results', `No loaded listings match. Load more listings or change your filters.`));
  }
}

function resetStoreFilters() {
  activeCatalog = 'all';
  search.value = '';
  typeFilter.value = 'All';
  sortSelect.value = 'newest';
  renderFilters();
  renderSetOptions();
  setFilter.value = 'All';
  renderInventory();
}

async function joinAppLaunchList(event) {
  event.preventDefault();
  launchMessage.textContent = '';
  launchMessage.classList.remove('is-error');
  if (!launchForm.reportValidity()) return;
  const formData = new FormData(launchForm);
  launchSubmit.disabled = true;
  launchSubmit.textContent = 'Joining…';
  try {
    const response = await fetch(`${API_ORIGIN}/api/waitlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: formData.get('email'),
        interest: '',
        company: formData.get('company'),
        consent: formData.get('consent') === 'on',
        source: 'official-store-app-launch',
        referralCode: new URLSearchParams(location.search).get('ref') || '',
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.success) throw new Error(payload.error || 'We could not add you right now. Please try again.');
    launchForm.hidden = true;
    launchSuccess.hidden = false;
    launchSuccess.focus({ preventScroll: true });
  } catch (error) {
    launchMessage.textContent = error instanceof Error ? error.message : 'We could not add you right now. Please try again.';
    launchMessage.classList.add('is-error');
  } finally {
    launchSubmit.disabled = false;
    launchSubmit.textContent = 'Notify me';
  }
}

const loadMore = document.getElementById('storeLoadMore');
const errorText = document.getElementById('storeErrorText');
const detailDialog = document.getElementById('storeProductDetails');
let detailTrigger = null;
let nextCursor = null;
let attemptedCursor = null;
let asOf = null;
let loading = false;
let hasLoaded = false;
let mustRestart = false;

function showProductDetails(item, trigger) {
  detailTrigger = trigger;
  document.getElementById('storeProductTitle').textContent = item.title;
  const body = document.getElementById('storeProductInfo');
  const product = item.product || {};
  const identity = [product.setName, product.itemNumber ? `#${product.itemNumber}` : '', product.edition].filter(Boolean).join(' · ');
  body.replaceChildren(element('p','store-card-category',catalogLabel(listingCatalogKey(item))));
  if (identity) body.append(element('p','store-card-details',identity));
  if (item.description) body.append(element('p','store-card-description',item.description));
  body.append(element('p','store-card-price',listingDisplayPrice(item)));
  if (item.includedCards?.length) {
    body.append(element('h3','','Original listing contents'));
    const lines = element('ul','store-details-list');
    for (const row of item.includedCards) lines.append(element('li','',`${row.quantity} × ${row.name}${row.itemNumber ? ` #${row.itemNumber}` : ''}${row.edition ? ` · ${row.edition}` : ''}`));
    body.append(lines);
  }
  if (item.includedCards?.length || item.includedTotalItems || /set|collection/i.test(item.listingKind || '')) {
    body.append(element('p','store-card-details','This shows the original contents, not current whole-set availability.'));
  }
  body.append(element('p','store-card-details','Browse only. Checkout is closed.'));
  detailDialog.showModal();
}

function validListing(item) {
  return item && typeof item.id === 'string' && item.id.length > 0 && typeof item.title === 'string'
    && (item.price === null || ((typeof item.price === 'number' || (typeof item.price === 'string' && item.price.trim()))
      && Number.isFinite(Number(item.price)) && Number(item.price) > 0)) && /^[A-Z]{3}$/.test(item.currency);
}

async function fetchPage(cursor) {
  if (loading) return;
  attemptedCursor = cursor;
  mustRestart = false;
  loading = true;
  errorPanel.hidden = true;
  retry.disabled = true;
  loadMore.disabled = true;
  status.lastElementChild.textContent = 'Loading listings. Checkout is closed.';
  try {
    const url = new URL('/api/storefront/listings/page', API_ORIGIN);
    url.searchParams.set('limit', '24');
    if (cursor) url.searchParams.set('cursor', cursor);
    const response = await fetch(url, {cache:'no-store',signal:AbortSignal.timeout(12000)});
    if (response.status === 400 && cursor) { mustRestart = true; throw new Error('cursor'); }
    if (!response.ok) throw new Error('unavailable');
    const payload = await response.json();
    const page = payload.data;
    if (!payload.success || !page || !Array.isArray(page.listings) || !page.listings.every(validListing)
      || typeof page.asOf !== 'string' || !Number.isFinite(Date.parse(page.asOf))
      || (cursor && page.asOf !== asOf) || (page.nextCursor !== null && (typeof page.nextCursor !== 'string' || !page.nextCursor || page.nextCursor.length > 1500 || page.nextCursor === cursor))) throw new Error('unavailable');
    inventory = Array.from(new Map([...(cursor ? inventory : []), ...page.listings].map(item => [item.id,item])).values());
    nextCursor = page.nextCursor;
    asOf = page.asOf;
    hasLoaded = true;
    renderFilters();
    renderSetOptions();
    renderInventory();
    status.lastElementChild.textContent = 'Browse inventory. Checkout is closed.';
  } catch {
    errorText.textContent = mustRestart
      ? 'This inventory page expired. Restart browsing to refresh the listings.'
      : hasLoaded ? 'Could not load more listings. Already loaded listings are still visible.' : 'Inventory is temporarily unavailable. Try again.';
    retry.textContent = mustRestart ? 'Restart browsing' : 'Try again';
    errorPanel.hidden = false;
    status.lastElementChild.textContent = 'Could not load inventory. Checkout is closed.';
  } finally {
    loading = false;
    retry.disabled = false;
    loadMore.disabled = false;
    loadMore.hidden = !nextCursor || !errorPanel.hidden;
    empty.hidden = !hasLoaded || inventory.length > 0;
  }
}
document.getElementById('storeProductClose').addEventListener('click', () => detailDialog.close());
detailDialog.addEventListener('close', () => { if (detailTrigger?.isConnected) detailTrigger.focus(); detailTrigger = null; });
for (const selector of ['.store-toolbar','.store-catalog-nav','#storeStatus','#storeResultsSummary','#storeGrid']) document.querySelector(selector).hidden = false;
search.addEventListener('input', renderInventory);
setFilter.addEventListener('change', renderInventory);
typeFilter.addEventListener('change', renderInventory);
sortSelect.addEventListener('change', renderInventory);
clearFilters.addEventListener('click', resetStoreFilters);
retry.addEventListener('click', () => void fetchPage(mustRestart ? null : attemptedCursor));
loadMore.addEventListener('click', () => { if (nextCursor) void fetchPage(nextCursor); });
launchForm.addEventListener('submit', joinAppLaunchList);
void verifyCheckoutReturn();
void fetchPage(null);
