import { SalesforceRecordContext } from '../types';

export function detectRecordFromUrl(url: string): SalesforceRecordContext | null {
  try {
    const parsed = new URL(url);
    // Matches /lightning/r/{ObjectApiName}/{RecordId}/view|edit|related or standard record paths
    const regex = /\/lightning\/r\/([^/]+)\/([a-zA-Z0-9]{15,18})(?:\/(?:view|edit|related.*))?/;
    const match = parsed.pathname.match(regex);

    if (match) {
      return {
        objectApiName: decodeURIComponent(match[1]),
        recordId: match[2],
        url,
      };
    }

    // Classic / legacy URL pattern /001XXXXXXXXXXXX or /500XXXXXXXXXXXX
    const classicRegex = /^\/([a-zA-Z0-9]{15,18})(?:[/?#]|$)/;
    const classicMatch = parsed.pathname.match(classicRegex);
    if (classicMatch) {
      return {
        objectApiName: 'Unknown (Classic URL)',
        recordId: classicMatch[1],
        url,
      };
    }

    return null;
  } catch {
    return null;
  }
}

export function extractRecordNameFromDom(): string | undefined {
  try {
    // Check common Lightning header title elements
    const titleEl =
      document.querySelector('h1.slds-page-header__title span') ||
      document.querySelector('h1.slds-page-header__title') ||
      document.querySelector('records-entity-label');

    if (titleEl && titleEl.textContent) {
      const text = titleEl.textContent.trim();
      if (text.length > 0 && text.length < 120) {
        return text;
      }
    }

    // Fallback: document.title without standard suffixes like " | Salesforce"
    if (document.title) {
      const cleanTitle = document.title
        .replace(/\s*\|\s*Salesforce.*$/i, '')
        .replace(/\s*-\s*Salesforce.*$/i, '')
        .trim();
      if (cleanTitle.length > 0 && cleanTitle.length < 120) {
        return cleanTitle;
      }
    }
  } catch {
    // Ignore DOM extraction errors
  }
  return undefined;
}

export function extractRecordTypeNameFromDom(): string | undefined {
  try {
    // Helper to query light and shadow DOM recursively
    const queryAllDeep = (selector: string, root: Document | Element | ShadowRoot = document): Element[] => {
      let results: Element[] = [];
      try {
        results = Array.from(root.querySelectorAll(selector));
      } catch {}
      try {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          const el = node as Element;
          if (el && el.shadowRoot) {
            results = results.concat(queryAllDeep(selector, el.shadowRoot));
          }
        }
      } catch {}
      return results;
    };

    // 1. Direct check for RecordType data fields or attributes
    const directTargets = queryAllDeep(
      '[data-field-name="RecordType"], [data-field="RecordTypeId"], [data-target-selection-name*="RecordType"], [records-highlights-details-item]'
    );
    for (const el of directTargets) {
      const text = el.textContent?.trim() || '';
      if (
        /record\s*type/i.test(text) ||
        el.getAttribute('data-field-name') === 'RecordType' ||
        el.getAttribute('data-target-selection-name')?.includes('RecordType')
      ) {
        const valEl =
          el.querySelector('lightning-formatted-text, slot[name="outputField"], .slds-truncate, a, p') || el;
        const val = valEl.textContent?.trim() || '';
        if (val && !/record\s*type/i.test(val) && val.length < 80) {
          return val;
        }
      }
    }

    // 2. Check common Lightning highlights details or fields labeled "Record Type"
    const labelElements = queryAllDeep(
      'span.test-id__field-label, span.slds-form-element__label, dt.slds-item__label, p.slds-text-title, label, .slds-form-element__label'
    );
    for (const label of labelElements) {
      const text = label.textContent?.trim() || '';
      if (/record\s*type/i.test(text)) {
        const parent = label.closest(
          'records-highlights-details-item, .slds-form-element, .slds-item, records-record-layout-item, lightning-primitive-cell-factory'
        );
        if (parent) {
          const valEl = parent.querySelector(
            'slot[name="outputField"], .slds-form-element__control, .slds-item__detail, .slds-truncate, lightning-formatted-text, a, span'
          );
          if (valEl && valEl.textContent) {
            const val = valEl.textContent.trim();
            if (val && !/record\s*type/i.test(val) && val.length < 80) {
              return val;
            }
          }
        }
      }
    }
  } catch {
    // Ignore DOM extraction errors
  }
  return undefined;
}

/**
 * Extracts an SObject API Name from Lightning Object Home or List View URLs
 * (/lightning/o/{ObjectApiName}/list or /home) as well as record URLs.
 */
export function detectObjectFromUrl(url: string): string | null {
  try {
    const rec = detectRecordFromUrl(url);
    if (rec && !rec.objectApiName.startsWith('Unknown')) {
      return rec.objectApiName;
    }
    const parsed = new URL(url);
    const objMatch = parsed.pathname.match(/\/lightning\/o\/([^/]+)(?:\/|$)/);
    if (objMatch) {
      return decodeURIComponent(objMatch[1]);
    }
  } catch {
    // Ignore malformed URLs
  }
  return null;
}
