import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/useAuth.js';
import { usePantry } from '../hooks/usePantry.js';
import { useMyMatches } from '../hooks/useMyMatches.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import IngredientPicker from '../components/IngredientPicker.jsx';
import MaxMissingSelect from '../components/MaxMissingSelect.jsx';
import RecipeResults from '../components/RecipeResults.jsx';
import PantryExpiryList from '../components/PantryExpiryList.jsx';
import PantrySortSelect from '../components/PantrySortSelect.jsx';
import { matchesQuery } from '../search.js';
import { daysUntil, expiryStatus, todayLocal } from '../dates.js';
import { DEFAULT_SORT, sortPantry } from '../sort.js';

// Both lists on this page scroll inside a frame once they pass this many items.
const SCROLL_AFTER = 8;

function PantryPage({ search }) {
  const { token } = useAuth();
  const { catalog } = search;
  usePageTitle('My pantry');

  const pantry = usePantry(token);
  const [maxMissing, setMaxMissing] = useState('');
  const [pantryQuery, setPantryQuery] = useState('');
  // Not remembered: every visit starts on the default.
  const [sortKey, setSortKey] = useState(DEFAULT_SORT);
  const matches = useMyMatches(token, pantry.version, maxMissing);
  // Set by a removal: the id of the row to focus, or null for the list heading.
  const [focusAfterRemove, setFocusAfterRemove] = useState(null);
  const listHeadingRef = useRef(null);

  // Runs after the removed row is gone. The heading is the fallback when no row is left.
  useEffect(() => {
    if (!focusAfterRemove) {
      return;
    }

    const target =
      focusAfterRemove.id === null
        ? listHeadingRef.current
        : document.getElementById(`toggle-${focusAfterRemove.id}`);
    target?.focus();
  }, [focusAfterRemove]);

  const inPantry = catalog.data.filter((ingredient) =>
    pantry.ids.includes(ingredient.id)
  );

  const visiblePantry = inPantry.filter((ingredient) =>
    matchesQuery(pantryQuery, ingredient.name)
  );

  // Filter first, then sort what is left.
  const sortedPantry = sortPantry(visiblePantry, pantry.details, sortKey);

  // Read on every render: past midnight it updates on the next re-render only.
  const today = todayLocal();

  // For the "Use soon" label on recipes: soon items only (not expired, not undated).
  // From the whole pantry, not visiblePantry: searching the list must not change the labels.
  const soonItems = inPantry
    .map((ingredient) => ({
      name: ingredient.name,
      expiresOn: pantry.details[ingredient.id]?.expiresOn ?? null,
    }))
    .filter((item) => expiryStatus(item.expiresOn, today) === 'soon')
    .map((item) => ({ name: item.name, daysLeft: daysUntil(item.expiresOn, today) }));

  // The row takes the focused button with it, so pick its neighbour before it goes.
  function removeItem(id) {
    const index = sortedPantry.findIndex((item) => item.id === id);
    const neighbour = sortedPantry[index + 1] ?? sortedPantry[index - 1];
    setFocusAfterRemove({ id: neighbour?.id ?? null });
    pantry.toggle(id);
  }

  const loading = catalog.status === 'loading' || pantry.status === 'loading';
  const ready = catalog.status === 'success' && pantry.status === 'success';

  return (
    <>
      <h2>My pantry</h2>

      {loading && <p className='status'>Loading your pantry…</p>}

      {catalog.status === 'error' && (
        <div role="alert">
          <p>Could not load ingredients: {catalog.error}</p>
          <button type="button" onClick={catalog.retry}>
            Try again
          </button>
        </div>
      )}

      {pantry.status === 'error' && (
        <div role="alert">
          <p>Could not load your pantry: {pantry.error}</p>
          <button type="button" onClick={pantry.retry}>
            Try again
          </button>
        </div>
      )}

      {ready && (
        <>
          {pantry.actionError && (
            <p role="alert">Could not update your pantry: {pantry.actionError}</p>
          )}

          <h3 ref={listHeadingRef} tabIndex={-1}>
            In your pantry
          </h3>
          {inPantry.length === 0 ? (
            <p className="status">Your pantry is empty. Tick some ingredients below.</p>
          ) : (
            <>
              <div className="list-search">
                <label htmlFor="pantry-search">Search your pantry</label>
                <input
                  id="pantry-search"
                  type="search"
                  value={pantryQuery}
                  onChange={(event) => setPantryQuery(event.target.value)}
                  placeholder="e.g. egg"
                />
                <PantrySortSelect id="pantry-sort" value={sortKey} onChange={setSortKey} />
              </div>
              {visiblePantry.length === 0 ? (
                <p className="status">No pantry items match &ldquo;{pantryQuery}&rdquo;.</p>
              ) : (
                <PantryExpiryList
                  items={sortedPantry}
                  expiry={pantry.expiry}
                  details={pantry.details}
                  today={today}
                  pendingIds={pantry.pendingIds}
                  onSave={pantry.setExpiry}
                  onSaveAmount={pantry.updateItem}
                  onRemove={removeItem}
                  scrollAfter={SCROLL_AFTER}
                />
              )}
            </>
          )}

          <IngredientPicker
            title="Add or remove ingredients"
            ingredients={catalog.data}
            selectedIds={pantry.ids}
            onToggle={pantry.toggle}
            pendingIds={pantry.pendingIds}
          />

          <div className="field">
            <MaxMissingSelect
              id="pantry-max-missing"
              value={maxMissing}
              onChange={setMaxMissing}
            />
          </div>

          <RecipeResults
            status={matches.status}
            data={matches.data}
            error={matches.error}
            scrollAfter={SCROLL_AFTER}
            searchable
            soonItems={soonItems}
          />
        </>
      )}
    </>
  );
}

export default PantryPage;