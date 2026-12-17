const assert = require('assert');
const fs = require('fs');
const path = require('path');
const App = require('../app.js');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`[PASS] ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`[FAIL] ${name}\n       ${error.stack || error.message}`);
  }
}

(async () => {
  await test('AI task button delegates to the persistent task workflow without a fake villa', async () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
    const body = source.match(/async function createTaskFromAI[\s\S]*?\n}/)?.[0] || '';
    assert.match(body, /await convertAiActionToTask/);
    assert.doesNotMatch(body, /appData\.maintenance\.push|['"]AZURE['"]/);
    assert.doesNotMatch(body, /Görev Başarıyla Oluşturuldu/);
  });

  await test('Command-center completion awaits the canonical write and returns its result', async () => {
    let call = null;
    const expected = { id: 'task-1', status: 'DONE' };
    const result = await App.runCommandCenterAction('COMPLETE_TASK', 'task-1', {
      updateOperationalTask: async (id, patch) => {
        call = { id, patch };
        return expected;
      }
    });
    assert.deepStrictEqual(call, { id: 'task-1', patch: { status: 'DONE' } });
    assert.strictEqual(result, expected);
  });

  await test('Maintenance resolution sends a numeric cost, not a sentence', async () => {
    let args = null;
    await App.runCommandCenterAction('RESOLVE_TICKET', 'ticket-1', {
      actualCost: 1250,
      resolveMaintenanceTicket: async (...received) => {
        args = received;
        return { success: true };
      }
    });
    assert.deepStrictEqual(args, ['ticket-1', 1250, 'Bakım', 'Arıza onarımı: başlıksız arıza']);
  });

  await test('A failed command-center write is propagated instead of reported as success', async () => {
    await assert.rejects(
      App.runCommandCenterAction('COMPLETE_TASK', 'task-2', {
        updateOperationalTask: async () => { throw new Error('database unavailable'); }
      }),
      /database unavailable/
    );
  });

  await test('Cancelled lead conversion is not turned into a success message', async () => {
    await assert.rejects(
      App.runCommandCenterAction('CONVERT_LEAD', 'lead-1', {
        convertLeadAction: async () => false
      }),
      /dönüştürülmedi/
    );
  });

  // 17.12.2026: bos gece satiri artik Firsatlar sayfasini acar; fiyati takvime yazan onay
  // oradaki 'Fiyatı takvime yaz' dugmesindedir (yetki kapisi renderOpportunitiesTab'ta).
  await test('Bugun gorev satiri bos gecede Firsatlar sayfasini acar; digerleri ilgili ekrana gider', async () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8').replace(/\r\n?/g, '\n');
    const i = source.indexOf('function openTeamTask(');
    const govde = source.slice(i, source.indexOf('\nfunction ', i + 10));
    assert.match(govde, /task\.type === 'GAP_NIGHT'\) \{\s*openOpportunitiesPage\(task\.entity/);
    assert.strictEqual((govde.match(/handleQuickActionTrigger\(/g) || []).length, 0);
    const r = source.indexOf('function renderOpportunitiesTab(');
    const sayfa = source.slice(r, source.indexOf('\nfunction ', r + 10));
    assert.match(sayfa, /const yazabilir = canWriteSalesRole\(role\) && canManageTenantRole\(role\)/);
    assert.match(sayfa, /yazabilir && fiyatVar \? .*applyOpportunityPrice/);
    assert.match(govde, /openTabFromDeepLink\(task\.target/);
    assert.doesNotMatch(govde, /['"]BELLA['"]/);
  });

  await test('Confirmed gap discount persists a real dated override', async () => {
    let payload = null;
    const action = {
      type: 'GAP_DISCOUNT',
      propertyId: '11111111-1111-4111-8111-111111111111',
      date: '2027-01-20',
      rate: 4500
    };
    await App.executeCanonicalAiAction(action, {
      saveManualPricingOverride: async input => {
        payload = input;
        return { success: true };
      }
    });
    assert.deepStrictEqual(payload, {
      propertyId: action.propertyId,
      startDate: action.date,
      endDate: action.date,
      rate: 4500,
      reason: 'Komuta Merkezi: boş gece fiyatı'
    });
  });

  await test('Today gap action resolves the same detected gap and its per-night price', async () => {
    const action = App.resolveGapDiscountAction('gap-2027-01-20-villa-key', [{
      villaKey: 'villa-key', checkIn: '2027-01-20', checkOut: '2027-01-23', nights: 3,
      discountPrice: 13500
    }], { 'villa-key': { id: '11111111-1111-4111-8111-111111111111' } });
    assert.deepStrictEqual(action, {
      type: 'GAP_DISCOUNT', propertyId: '11111111-1111-4111-8111-111111111111',
      startDate: '2027-01-20', endDate: '2027-01-22', rate: 4500
    });
  });

  // Bos gece indirimi fiyat takviminin okudugu defter (phase101) disinda bir
  // yere yazarsa "takvime kaydedildi" yalan olur (temizlik 13.11.2026).
  await test('Gap discount writes every night to the price calendar ledger', async () => {
    const tenantId = '33333333-3333-4333-8333-333333333333';
    const propertyId = '44444444-4444-4444-8444-444444444444';
    let upsert = null;
    App.setActiveTenant({ id: tenantId });
    App.setAppData({ tenantId, villas: { V: { id: propertyId, slug: 'V', floor: 4000 } }, propertyDailyPrices: [], phase101SchemaReady: true });
    App.setSupabaseClient({
      rpc: async () => { throw new Error('RPC beklenmiyordu'); },
      from: table => ({
        upsert: (rows, options) => {
          upsert = { table, rows, options };
          return { select: async () => ({ data: rows, error: null }) };
        }
      })
    });
    await App.saveManualPricingOverride({ propertyId, startDate: '2027-01-20', endDate: '2027-01-21', rate: 4500, reason: 'Test override' });
    assert.strictEqual(upsert.table, 'property_daily_prices');
    assert.strictEqual(upsert.options.onConflict, 'property_id,price_date');
    assert.deepStrictEqual(upsert.rows.map(r => [r.price_date, r.price, r.source, r.tenant_id]), [
      ['2027-01-20', 4500, 'MANUAL', tenantId], ['2027-01-21', 4500, 'MANUAL', tenantId]
    ]);
    assert.strictEqual(App.getAppData().propertyDailyPrices.length, 2, 'takvim yenilemeden yeni fiyati gormeli');
    // Taban fiyat korumasi eski RPC'deki gibi durur.
    await assert.rejects(App.saveManualPricingOverride({ propertyId, startDate: '2027-01-20', endDate: '2027-01-20', rate: 3000 }), /taban fiyat/);
  });

  await test('Cloud booking deletion refuses a booking without a UUID', async () => {
    const tenantId = '22222222-2222-4222-8222-222222222222';
    let rpcCalls = 0;
    App.setActiveTenant({ id: tenantId });
    App.setSupabaseClient({
      rpc: async () => {
        rpcCalls += 1;
        return { data: null, error: null };
      }
    });
    App.setAppData({
      bookings: [{ id: 'REZ-LEGACY-1', guest: 'Test', checkIn: '2027-02-01', checkOut: '2027-02-03' }],
      cleaningTasks: []
    });

    await assert.rejects(App.deleteBooking('REZ-LEGACY-1'), /UUID|bulut kimliği/i);
    assert.strictEqual(rpcCalls, 0);
    assert.strictEqual(App.getAppData().bookings.length, 1);
    const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
    assert.match(source, /async function deleteBookingUI[\s\S]*await deleteBooking\(bookingId\)[\s\S]*catch/);
    assert.doesNotMatch(source, /onclick="deleteBooking\(/);
  });

  console.log(`\nTEST SUMMARY: ${passed} / ${passed + failed} TESTS PASSED (${failed} FAILED)`);
  if (failed > 0) process.exit(1);
})().catch(error => {
  console.error(error);
  process.exit(1);
});
