import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CardView } from './Cards';
import { JourneyTray } from './JourneyTray';
import { VehicleCard, VehicleCarousel } from './VehicleCard';
import type { Card, Journey, Vehicle } from './types';

const render = (card: Card) => renderToStaticMarkup(<CardView card={card} lang="en" apiBaseUrl="http://localhost:3001" />);

describe('credit application card', () => {
    const base: Card = {
        kind: 'credit_application',
        label: 'Secure Credit Application',
        url: '/public/credit-link/abc.def',
        providerName: 'Tekion',
        cta: 'Apply for Financing',
        note: 'Opens securely in a new tab.',
        preview: false,
    };
    it('links only through the signed backend endpoint, in a new tab, without leaking a vendor URL', () => {
        const html = render(base);
        expect(html).toContain('href="http://localhost:3001/api/public/credit-link/abc.def"');
        expect(html).toContain('target="_blank"');
        expect(html).toContain('rel="noopener noreferrer"');
        expect(html).toContain('Apply for Financing');
        expect(html).toContain('Tekion');
        expect(html).not.toMatch(/tekioncloud|token=/);
        expect(html).not.toContain('Demo preview');
    });
    it('labels demo previews', () => {
        expect(render({ ...base, preview: true } as Card)).toContain('Demo preview');
    });
});

describe('out-the-door card', () => {
    it('requested quotes never show a total', () => {
        const html = render({
            kind: 'otd_quote',
            id: 'q1',
            vin: 'V',
            vehicleLabel: '2025 Jeep Compass Latitude 4x4',
            status: 'requested',
            paymentMethod: 'CASH',
            lines: [],
            total: null,
            assumptions: [],
            missingInputs: ['tax_rate'],
            preliminary: true,
        });
        expect(html).toContain('Quote requested');
        expect(html).toContain('Cash');
        expect(html).not.toMatch(/Estimated total|\$\d/);
    });
    it('estimates are itemized and labeled preliminary', () => {
        const html = render({
            kind: 'otd_quote',
            id: 'q1',
            vin: 'V',
            vehicleLabel: 'Car',
            status: 'estimate',
            paymentMethod: 'UNDECIDED',
            lines: [
                { label: 'Vehicle price', amount: 30000, kind: 'price' },
                { label: 'Sales tax (6%)', amount: 1800, kind: 'tax' },
            ],
            total: 31800,
            assumptions: ['Registration in IL'],
            missingInputs: [],
            preliminary: true,
        });
        expect(html).toContain('$31,800');
        expect(html).toContain('Preliminary — not a written offer.');
    });
});

describe('payment card', () => {
    it('shows one concise disclosure; full terms are collapsed', () => {
        const html = render({
            kind: 'payment',
            vin: 'V',
            monthly: 732,
            apr: 7.9,
            aprSource: 'ILLUSTRATIVE',
            termMonths: 72,
            downPayment: 0,
            tradeEquity: 0,
            price: 41890,
            includesTaxAndFees: false,
            disclaimer: 'Illustrative estimate only — long legal text',
            policyVersion: 'v1',
        });
        expect(html).toContain('$732');
        expect(html).toContain('Finance estimate');
        expect(html).toContain('VIN V');
        expect(html).toContain('not a lease payment');
        expect(html.match(/not a financing offer/gi)?.length).toBe(1);
        expect(html).toContain('aria-expanded="false"');
        expect(html).not.toContain('long legal text'); // inside collapsed details
    });
});

describe('vehicle card + carousel', () => {
    const v: Vehicle = { vin: 'DEMO1', year: 2025, make: 'Jeep', model: 'Wrangler', trim: 'Sport S 4x4', price: 41890, simulated: true, photos: [], condition: 'new', stock: 'DEMO-WR1' };
    const card = (x: Vehicle) => (
        <VehicleCard v={x} lang="en" paymentsEnabled savedEnabled compareEnabled saved={false} inCompare={false} onAsk={() => undefined} onToggleSave={() => undefined} onToggleCompare={() => undefined} />
    );
    it('badges simulated vehicles and uses a neutral placeholder (no stock photo)', () => {
        const html = renderToStaticMarkup(card(v));
        expect(html).toContain('Demo vehicle');
        expect(html).toContain('No photo available');
        expect(html).not.toContain('<img');
        expect(html).toContain('Stock #DEMO-WR1');
    });
    it('renders exactly the vehicles given, with accessible prev/next controls', () => {
        const html = renderToStaticMarkup(
            <VehicleCarousel count={3} lang="en">
                {[v, { ...v, vin: 'D2' }, { ...v, vin: 'D3' }].map((x) => (
                    <div role="listitem" key={x.vin}>
                        {card(x)}
                    </div>
                ))}
            </VehicleCarousel>,
        );
        expect(html.match(/role="listitem"/g)?.length).toBe(3);
        expect(html).toContain('aria-label="Previous vehicle"');
        expect(html).toContain('aria-label="Next vehicle"');
        expect(html).toContain('1 of 3');
    });
    it('a single vehicle has no carousel chrome', () => {
        const html = renderToStaticMarkup(<VehicleCarousel count={1} lang="en">{card(v)}</VehicleCarousel>);
        expect(html).not.toContain('Next vehicle');
    });
});

describe('trade card', () => {
    it('no value until the dealership records one', () => {
        const html = render({ kind: 'trade', id: 't', summary: '2019 Jeep Cherokee', appraisalVerified: false, value: null });
        expect(html).not.toMatch(/\$\d/);
        expect(html).toContain('Appraisal by the dealership');
    });
    it('a manager offer shows amount, expiry and the financing separation', () => {
        const html = render({ kind: 'trade', id: 't', summary: '2019 Jeep Cherokee', appraisalVerified: true, value: { kind: 'FINAL_OFFER', amount: 19250, low: null, high: null, expiresAt: '2026-10-21T12:00:00Z' } });
        expect(html).toContain('$19,250');
        expect(html).toContain('Dealer offer');
        expect(html).toContain('Valid through');
        expect(html).toContain('Separate from any financing decision');
    });
    it('estimates are labeled as not offers', () => {
        const html = render({ kind: 'trade', id: 't', summary: 'x', appraisalVerified: true, value: { kind: 'MARKET_ESTIMATE', amount: null, low: 18000, high: 21000, expiresAt: null } });
        expect(html).toContain('Estimate — not an offer');
        expect(html).toContain('$18,000–$21,000');
    });
});

describe('journey tray', () => {
    it('hides a payment that belongs to a different vehicle and keeps the trade', () => {
        const journey: Journey = {
            selectedVehicle: { vin: 'COMPASSVIN123456', label: '2025 Jeep Compass' },
            payment: { vin: 'GRANDCHERVIN1234', monthly: 785, termMonths: 72, downPayment: 0, aprSource: 'ILLUSTRATIVE', product: 'finance', status: 'estimate' },
            trade: { summary: 'Ferrari 458' },
        };
        const html = renderToStaticMarkup(<JourneyTray journey={journey} lang="en" />);
        expect(html).toContain('2025 Jeep Compass');
        expect(html).toContain('Ferrari 458');
        expect(html).not.toContain('$785');
        expect(html).not.toContain('Finance estimate');
    });
});

describe('dealership handoff card', () => {
    const card: Card = {
        kind: 'dealership',
        storeId: 'chevy',
        name: 'Dial Chevy of Chicago',
        sideOfTown: 'South Side',
        brands: ['Chevrolet'],
        address: '6603 S Western Ave, Chicago, IL 60636',
        focus: 'new',
        note: "Opens this store's current inventory on its own website. Confirm availability and price with the store.",
        links: [
            { key: 'newInventory', label: 'View new inventory', url: 'https://www.dialchevy.com/searchnew.aspx', primary: true },
            { key: 'usedInventory', label: 'View used inventory', url: 'https://www.dialchevy.com/searchused.aspx' },
            { key: 'callSales', label: 'Call sales 773-423-3000', url: 'tel:+17734233000' },
            { key: 'bad', label: 'Bad', url: 'javascript:alert(1)' },
            { key: 'plain', label: 'Plain', url: 'http://insecure.example/' },
        ],
    };
    it('renders the store, its links in a new tab and its phone as a tel link', () => {
        const html = render(card);
        expect(html).toContain('Dial Chevy of Chicago');
        expect(html).toContain('South Side');
        expect(html).toContain('href="https://www.dialchevy.com/searchnew.aspx"');
        expect(html).toContain('href="tel:+17734233000"');
        expect(html.match(/target="_blank"/g)).toHaveLength(2);
        expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(2);
        expect(html).toContain('Confirm availability and price with the store');
    });
    it('drops any link that is not https or tel', () => {
        const html = render(card);
        expect(html).not.toContain('javascript:');
        expect(html).not.toContain('insecure.example');
    });
    it('renders nothing when no safe link remains', () => {
        expect(render({ ...card, links: [{ key: 'x', label: 'x', url: 'ftp://x' }] } as Card)).toBe('');
    });
});

describe('repeated dealership card', () => {
    const card: Card = {
        kind: 'dealership',
        storeId: 'jeep-north',
        name: 'Jeep of Chicago',
        sideOfTown: 'North Side',
        brands: ['Jeep'],
        address: '5950 N Western Ave, Chicago, IL 60659',
        focus: 'contact',
        note: 'Links open the store website.',
        links: [
            { key: 'callSales', label: 'Llamar a ventas 773-334-3400', url: 'tel:+17733343400', primary: true },
            { key: 'contact', label: 'Contactar', url: 'https://www.jeepofchicago.com/contact' },
        ],
    };
    it('compact: buttons only, no repeated address or note', () => {
        const html = renderToStaticMarkup(<CardView card={card} lang="en" apiBaseUrl="" variant="compact" />);
        expect(html).toContain('href="tel:+17733343400"');
        expect(html).toContain('aria-label="Jeep of Chicago"');
        expect(html).not.toContain('5950 N Western Ave');
        expect(html).not.toContain('Links open the store website.');
    });
    it('hidden: renders nothing', () => {
        expect(renderToStaticMarkup(<CardView card={card} lang="en" apiBaseUrl="" variant="hidden" />)).toBe('');
    });
    it('captions follow the language the card was written in, not the current UI language', () => {
        const html = renderToStaticMarkup(<CardView card={card} lang="es" apiBaseUrl="" />);
        expect(html).toContain('Se abre de forma segura en otra pestaña.');
        expect(html).not.toContain('Opens securely in a new tab.');
    });
});
