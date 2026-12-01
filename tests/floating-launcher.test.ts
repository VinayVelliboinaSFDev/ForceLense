import { describe, it, expect } from 'vitest';
import { clampLauncherTop, isSalesforceHostname } from '../src/content/floating-launcher';
import { detectObjectFromUrl } from '../src/content/record-detector';

describe('Floating Right-Edge Launcher Utilities', () => {
  it('clamps launcher top position inside safe viewport bounds', () => {
    expect(clampLauncherTop(-50, 800, 128, 20)).toBe(20);
    expect(clampLauncherTop(900, 800, 128, 20)).toBe(652);
    expect(clampLauncherTop(300, 800, 128, 20)).toBe(300);
    expect(clampLauncherTop(Number.NaN, 800, 128, 20)).toBe(220);
  });

  it('recognizes Salesforce hostnames only', () => {
    expect(isSalesforceHostname('acme.lightning.force.com')).toBe(true);
    expect(isSalesforceHostname('acme.my.salesforce.com')).toBe(true);
    expect(isSalesforceHostname('na1.salesforce.com')).toBe(true);
    expect(isSalesforceHostname('example.com')).toBe(false);
  });

  it('extracts object API names from Lightning record and list URLs', () => {
    expect(
      detectObjectFromUrl('https://acme.lightning.force.com/lightning/o/Opportunity/list?filterName=Recent')
    ).toBe('Opportunity');
    expect(
      detectObjectFromUrl('https://acme.lightning.force.com/lightning/r/Case/500xx0000012345/view')
    ).toBe('Case');
    expect(
      detectObjectFromUrl('https://acme.lightning.force.com/lightning/page/home')
    ).toBeNull();
  });
});
