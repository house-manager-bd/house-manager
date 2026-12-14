import { expect, test, type Browser } from "@playwright/test";
import { accounts, dhakaDate, hasPasswords, logIn, runId, startsWith, T, testPhoto } from "./support";

// F12: the whole TO-LET story in one test, the way two people use the site.
// A landlord adds a building and a flat, posts an ad with photos (an admin
// approves it if it waits for review), a member sends a request, the
// landlord shortlists it and writes, adds a visit time that the member
// books, and makes an offer; the member accepts with NID, photo and address,
// and both sides see the tenancy. The ad is then rented. Since H1 the
// landlord opens the tenancy from Tenants and the member opens My home; since
// H2 the landlord records the first rent and both open its receipt; since H3
// the member reports an urgent problem with a photo and the landlord starts
// work on it with a note; since H4 the landlord adds an electricity bill to
// the paid month and records it, and the receipt shows the month's lines;
// since H5 the member fills in the DMP tenant form and the landlord prepares
// the rental agreement, and each side opens the other's paper; since H6 the
// landlord posts a water notice that the member reads, and the member sends
// a fire alert that the landlord answers and closes as all clear.
//
// It writes real data. Run it on a laptop against `npm run dev` or against
// a preview, then delete the data with Query B of docs/testing/demo-setup.md.

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

async function signedIn(browser: Browser, email: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await logIn(page, email);
  return page;
}

test("a new ad becomes a confirmed tenancy", async ({ browser }) => {
  test.skip(!hasPasswords(), "Set E2E_PASSWORD (docs/testing/F12.md section 6).");
  const id = runId();
  const title = `E2E ${id} two bedroom flat for a family`;
  const landlord = await signedIn(browser, accounts.landlord);
  let listingId = "";
  let requestId = "";
  let memberNid = "";

  await test.step("landlord adds a building", async () => {
    await landlord.goto("/en/dashboard/properties/new?next=post");
    await landlord.getByRole("radio", { name: T.Enums.myRole.owner, exact: true }).check();
    await landlord.getByLabel(T.BuildingForm.name, { exact: true }).fill(`E2E ${id} House`);
    await landlord.getByLabel("Thana", { exact: true }).selectOption({ label: "Mirpur Model" });
    await landlord.getByLabel("Area", { exact: true }).selectOption({ label: "Mirpur 10" });
    await landlord.getByLabel(T.BuildingForm.totalFloors, { exact: true }).fill("6");
    await landlord.getByRole("button", { name: T.BuildingForm.next, exact: true }).click();
    // Part 2: address, and the pin starts at the area's centre.
    await landlord.getByLabel(T.BuildingForm.roadAddress, { exact: true }).fill("Road 3, Section 10");
    await landlord.getByLabel(T.BuildingForm.houseNo, { exact: true }).fill(`E2E-${id}`);
    await landlord.getByRole("button", { name: T.BuildingForm.useAreaCenter, exact: true }).click();
    await landlord.getByRole("button", { name: T.BuildingForm.next, exact: true }).click();
    await landlord.getByRole("button", { name: T.BuildingForm.next, exact: true }).click();
    await landlord.getByRole("button", { name: T.BuildingForm.save, exact: true }).click();
    // With ?next=post, saving goes on to the unit step of the post-ad wizard.
    await landlord.waitForURL(/\/en\/post\?building=/);
  });

  await test.step("landlord adds a flat and fills in the ad", async () => {
    // A new building has no units, so the unit form is already open.
    const unitName = landlord.getByLabel(T.UnitForm.label, { exact: true });
    if (!(await unitName.isVisible())) await landlord.getByRole("button", { name: T.Wizard.addNewUnit, exact: true }).click();
    await unitName.fill("2A");
    await landlord.getByLabel(T.UnitForm.bedrooms, { exact: true }).fill("2");
    await landlord.getByLabel(T.UnitForm.bathrooms, { exact: true }).fill("2");
    await landlord.getByRole("button", { name: T.UnitForm.save, exact: true }).click();
    // Saving the unit creates the draft and opens step 3 at /post/<draft id>.
    await landlord.waitForURL(/\/en\/post\/[0-9a-f-]{36}/);
    listingId = landlord.url().match(UUID)![0];

    // Step 3: ad type, title, description, date.
    await landlord.getByRole("radio", { name: startsWith(T.Enums.listingType.flat) }).check();
    await landlord.getByLabel(T.Wizard.adTitle, { exact: true }).fill(title);
    await landlord
      .getByLabel(T.Wizard.description, { exact: true })
      .fill("A bright flat with two bedrooms, a lift and a generator. Written by the end-to-end test.");
    await landlord.getByLabel(T.Wizard.availableFrom, { exact: true }).fill(dhakaDate(10));
    await landlord.getByRole("button", { name: T.Wizard.saveAndNext, exact: true }).click();
    // Step 4: rent and costs.
    await landlord.getByLabel(T.Wizard.monthlyRent, { exact: true }).fill("18000");
    await landlord.getByLabel(T.Wizard.advanceMonths, { exact: true }).fill("1");
    await landlord.getByLabel(T.Wizard.electricity, { exact: true }).selectOption("prepaid");
    await landlord.getByLabel(T.Wizard.water, { exact: true }).selectOption("included");
    await landlord.getByRole("button", { name: T.Wizard.saveAndNext, exact: true }).click();
    // Step 5: who can rent and the contact number.
    await landlord.getByRole("checkbox", { name: startsWith(T.Enums.tenantType.family) }).check();
    await landlord.getByRole("button", { name: T.Wizard.saveAndNext, exact: true }).click();
    // Step 6: four new photos.
    await landlord
      .locator('input[type="file"]')
      .setInputFiles([1, 2, 3, 4].map((n) => testPhoto(Date.now() + n)));
    await expect(landlord.getByText(T.Photos.enough)).toBeVisible({ timeout: 60_000 });
    await landlord.getByRole("button", { name: T.Wizard.saveAndNext, exact: true }).click();
  });

  await test.step("landlord publishes, and an admin approves if needed", async () => {
    const publish = landlord.getByRole("button", { name: new RegExp(`^(${T.Wizard.submit}|${T.Wizard.submitReview})$`) });
    await publish.click();
    await landlord.waitForURL(new RegExp(`/en/ads/${listingId}`));
    if (landlord.url().includes("submitted=review")) {
      const admin = await signedIn(browser, accounts.admin);
      await admin.goto(`/en/ads/${listingId}`);
      await admin.getByRole("button", { name: T.Admin.approve, exact: true }).click();
      await expect(admin.getByText(T.Admin.done.approve)).toBeVisible();
      await admin.context().close();
    }
  });

  const seeker = await signedIn(browser, accounts.seeker);

  await test.step("member finds the ad and sends a request", async () => {
    await seeker.goto(`/en/ads/${listingId}`);
    await expect(seeker.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await seeker.getByRole("button", { name: T.RequestForm.open, exact: true }).click();
    await seeker.getByRole("radio", { name: startsWith(T.Enums.householdType.family) }).check();
    await seeker.getByLabel(T.RequestForm.members, { exact: true }).fill("3");
    await seeker.getByLabel(T.RequestForm.occupation, { exact: true }).fill("Teacher");
    await seeker.getByLabel(T.RequestForm.moveIn, { exact: true }).fill(dhakaDate(20));
    await seeker.getByLabel(T.RequestForm.message, { exact: true }).fill("We are a family of three.");
    await seeker.getByRole("button", { name: T.RequestForm.send, exact: true }).click();
    await expect(seeker.getByText(T.RequestForm.sentTitle)).toBeVisible();
    await seeker.goto("/en/dashboard/requests");
    // The request's own page (messages, offer, visit) is linked from its card.
    const card = seeker.getByRole("listitem").filter({ has: seeker.getByRole("heading", { name: title }) });
    const href = await card.locator('a[href*="/dashboard/requests/"]').first().getAttribute("href");
    requestId = href!.match(UUID)![0];
  });

  await test.step("landlord shortlists the request and writes a message", async () => {
    await landlord.goto(`/en/dashboard/requests/${requestId}`);
    await landlord.getByRole("button", { name: T.Inbox.shortlist, exact: true }).click();
    await expect(landlord.getByText(T.Inbox.doneShortlisted)).toBeVisible();
    await landlord.getByLabel(T.Thread.composeLabel, { exact: true }).fill(`Hello from the landlord, ${id}.`);
    await landlord.getByRole("button", { name: T.Thread.send, exact: true }).click();
    await expect(landlord.getByText(`Hello from the landlord, ${id}.`)).toBeVisible();
  });

  await test.step("landlord adds visit times and the member books one", async () => {
    await landlord.goto(`/en/dashboard/ads/${listingId}/viewings`);
    await landlord.getByLabel(T.Viewing.day, { exact: true }).selectOption({ index: 1 });
    await landlord.getByLabel(T.Viewing.from, { exact: true }).selectOption({ label: "10:00 am" });
    await landlord.getByLabel(T.Viewing.to, { exact: true }).selectOption({ label: "11:00 am" });
    await landlord.getByRole("button", { name: T.Viewing.add, exact: true }).click();
    await expect(landlord.getByText(/visit times? added/)).toBeVisible();

    await seeker.goto(`/en/dashboard/requests/${requestId}`);
    await expect(seeker.getByText(`Hello from the landlord, ${id}.`)).toBeVisible();
    await seeker.locator("#visit").getByRole("button").filter({ hasText: "10:00" }).first().click();
    await seeker.getByRole("button", { name: T.Viewing.book, exact: true }).click();
    await expect(seeker.getByText(T.Viewing.doneBooked)).toBeVisible();
  });

  await test.step("landlord makes an offer", async () => {
    await landlord.goto(`/en/dashboard/requests/${requestId}`);
    await landlord.getByRole("button", { name: T.Offer.make, exact: true }).click();
    await landlord.getByRole("button", { name: T.Offer.send, exact: true }).click();
    await expect(landlord.getByRole("status").getByText(T.Offer.doneOffered)).toBeVisible();
  });

  await test.step("member accepts with NID, photo and address", async () => {
    await seeker.goto(`/en/dashboard/requests/${requestId}`);
    await seeker.getByRole("button", { name: T.Offer.accept, exact: true }).click();
    const nid = String(Date.now()).slice(-10);
    memberNid = nid;
    await seeker.getByLabel(T.Offer.nid, { exact: true }).fill(nid);
    await seeker.locator('input[type="file"]').setInputFiles(testPhoto(Date.now(), 800, 800));
    await seeker.getByLabel(T.Offer.permanentAddress, { exact: true }).fill("Village Test, Post Office Test, Savar, Dhaka");
    await seeker.getByRole("checkbox").check();
    await seeker.getByRole("button", { name: T.Offer.confirm, exact: true }).click();
    await expect(seeker.getByText(T.Offer.doneAccepted)).toBeVisible({ timeout: 60_000 });
    await expect(seeker.getByText(T.Offer.tenancyTitleSeeker)).toBeVisible();
  });

  await test.step("both sides see the tenancy, and the ad is rented", async () => {
    await landlord.goto(`/en/dashboard/requests/${requestId}`);
    await expect(landlord.getByText(T.Offer.tenantDetails).first()).toBeVisible();
    await landlord.goto(`/en/ads/${listingId}`);
    await expect(landlord.locator("main")).toContainText(T.Enums.listingStatus.rented);
  });

  // H1: the tenancy stays active, so docs/testing/H1.md can start from it.
  await test.step("the landlord finds the tenant on Tenants, the member finds My home", async () => {
    await landlord.goto("/en/dashboard/tenants");
    const building = landlord.getByTestId("tenants-building").filter({ hasText: `E2E ${id} House` });
    await expect(building).toBeVisible();
    await building.getByTestId("tenancy-row").first().click();
    await landlord.waitForURL(/\/dashboard\/tenancies\//);
    await expect(landlord.getByRole("heading", { level: 1 })).toContainText("2A");
    await expect(landlord.getByRole("button", { name: T.Tenancy.endOpen, exact: true })).toBeVisible();

    await seeker.goto("/en/dashboard/home");
    await expect(seeker.getByTestId("tenancy-view").getByRole("heading", { level: 2 }).first()).toContainText(`E2E ${id} House`);
    await expect(seeker.getByTestId("house-rules").or(seeker.getByText(T.Tenancy.noRules))).toBeVisible();
  });

  // H2: the landlord records the first month's rent and gets receipt 0001 of
  // the new building's book; the member finds it under My home.
  await test.step("the landlord records rent and opens the receipt, the member sees it", async () => {
    await expect(landlord.getByTestId("rent-ledger")).toBeVisible();
    await landlord.getByTestId("rent-record-open").click();
    const form = landlord.getByTestId("rent-record-form");
    await form.getByRole("radio", { name: T.Enums.paymentMethod.cash, exact: true }).check();
    await form.getByRole("button", { name: T.Rent.recordConfirm, exact: true }).click();
    await landlord.waitForURL(/\/dashboard\/receipts\//);
    await expect(landlord.getByTestId("receipt-no")).toHaveText("0001");
    await expect(landlord.getByTestId("receipt-words")).toContainText("Taka");

    await seeker.goto("/en/dashboard/home");
    const receipts = seeker.getByTestId("rent-receipt-row");
    await expect(receipts).toHaveCount(1);
    await receipts.first().click();
    await seeker.waitForURL(/\/dashboard\/receipts\//);
    await expect(seeker.getByTestId("receipt-no")).toHaveText("0001");
    await expect(seeker.getByTestId("receipt-void-open")).toHaveCount(0);
  });

  // H3: the member reports an urgent problem with a photo from My home; the
  // landlord finds it on Maintenance and starts work with a note, which the
  // member then reads on the request's page.
  await test.step("the member reports a problem, the landlord starts work on it", async () => {
    const problem = `E2E ${id}: the kitchen tap leaks and the floor gets wet.`;
    await seeker.goto("/en/dashboard/home");
    await seeker.getByTestId("maintenance-raise-open").click();
    const form = seeker.getByTestId("maintenance-raise-form");
    await form.getByRole("radio", { name: startsWith(T.Enums.maintenanceCategory.plumbing) }).check();
    await form.getByRole("radio", { name: startsWith(T.Enums.maintenancePriority.urgent) }).check();
    await form.getByLabel(T.Maintenance.description, { exact: true }).fill(problem);
    await form.getByTestId("maintenance-photo-input").setInputFiles(testPhoto(Date.now(), 800, 600));
    await form.getByRole("button", { name: T.Maintenance.raiseConfirm, exact: true }).click();
    await seeker.waitForURL(/\/dashboard\/maintenance\//, { timeout: 60_000 });
    await expect(seeker.getByText(T.Maintenance.doneRaised)).toBeVisible();
    await expect(seeker.getByTestId("maintenance-photos").locator("img")).toHaveCount(1);

    await landlord.goto("/en/dashboard/maintenance");
    const building = landlord.getByTestId("maintenance-building").filter({ hasText: `E2E ${id} House` });
    await building.getByTestId("maintenance-row").first().click();
    await landlord.waitForURL(/\/dashboard\/maintenance\//);
    await expect(landlord.getByTestId("maintenance-description")).toHaveText(problem);
    const update = landlord.getByTestId("maintenance-update-form");
    await update.getByTestId("maintenance-answer-in_progress").check();
    await update.getByLabel(T.Maintenance.noteOptional, { exact: true }).fill("The plumber comes tomorrow morning.");
    await update.getByRole("button", { name: T.Maintenance.updateConfirm, exact: true }).click();
    await expect(landlord.getByText(T.Maintenance.doneUpdated)).toBeVisible();

    await seeker.reload();
    await expect(seeker.getByTestId("maintenance-status")).toContainText(T.Enums.maintenanceStatus.in_progress);
    await expect(seeker.getByTestId("maintenance-history")).toContainText("The plumber comes tomorrow morning.");
  });

  // H4: the building shows on Rent collection; the landlord adds an
  // electricity bill of 1,200 to the month paid above, records it, and the
  // receipt (0002) shows the month's rent and bill. The member sees the bill.
  await test.step("the landlord adds a bill and records it, the member sees it", async () => {
    await landlord.goto("/en/dashboard/collection");
    const card = landlord.getByTestId("collection-building").filter({ hasText: `E2E ${id} House` });
    await expect(card).toBeVisible();
    await expect(card.getByTestId("collection-units")).toContainText("1 unit");

    await landlord.goto("/en/dashboard/tenants");
    const building = landlord.getByTestId("tenants-building").filter({ hasText: `E2E ${id} House` });
    await building.getByTestId("tenancy-row").first().click();
    await landlord.waitForURL(/\/dashboard\/tenancies\//);
    await landlord.getByTestId("bills-add-open").click();
    const form = landlord.getByTestId("bills-add-form");
    await form.getByTestId("bills-amount-electricity").fill("1200");
    await form.getByTestId("bills-add-confirm").click();
    await landlord.waitForURL(/done=bills/);
    await expect(landlord.getByText(T.Bills.doneBills)).toBeVisible();
    await expect(landlord.getByTestId("bills-line")).toHaveCount(1);

    await landlord.getByTestId("rent-record-open").click();
    const record = landlord.getByTestId("rent-record-form");
    await expect(record.getByLabel(T.Rent.amount, { exact: true })).toHaveValue("1200");
    await record.getByRole("radio", { name: T.Enums.paymentMethod.cash, exact: true }).check();
    await record.getByRole("button", { name: T.Rent.recordConfirm, exact: true }).click();
    await landlord.waitForURL(/\/dashboard\/receipts\//);
    await expect(landlord.getByTestId("receipt-no")).toHaveText("0002");
    await expect(landlord.getByTestId("receipt-breakdown")).toContainText(T.Enums.chargeKind.electricity);
    await expect(landlord.getByTestId("receipt-month-total")).toHaveText("৳ 19,200");
    await expect(landlord.getByTestId("receipt-left-after")).toHaveText("৳ 0");

    await seeker.goto("/en/dashboard/home");
    await expect(seeker.getByTestId("bills-line")).toHaveCount(1);
    await expect(seeker.getByTestId("bills-add-open")).toHaveCount(0);
  });

  // H5: the member fills in the DMP tenant form from My home; the landlord
  // prepares the rental agreement with their own details; each opens the
  // other's paper, and the full NID shows only after Show.
  await test.step("the member fills in the DMP form, the landlord prepares the agreement", async () => {
    await seeker.goto("/en/dashboard/home");
    await seeker.getByTestId("papers-dmp-edit").click();
    await seeker.waitForURL(/\/dmp-form\/edit/);
    const form = seeker.getByTestId("dmp-edit-form");
    await form.getByTestId("dmp-edit-father").fill(`E2E ${id} Father`);
    await form.getByTestId("dmp-edit-birth").fill("1990-04-12");
    await form.getByTestId("dmp-edit-marital-married").check();
    await form.getByTestId("dmp-edit-emergency-name").fill("Karim Hasan");
    await form.getByTestId("dmp-edit-emergency-relation").fill("Brother");
    await form.getByTestId("dmp-edit-emergency-phone").fill("01911000009");
    await form.getByTestId("dmp-edit-emergency-address").fill("House 9, Road 2, Uttara, Dhaka");
    await form.getByTestId("dmp-edit-member-add").click();
    await form.getByTestId("dmp-edit-member-name").fill("Salma Begum");
    await form.getByTestId("dmp-edit-member-age").fill("32");
    await form.getByTestId("dmp-edit-save").click();
    await seeker.waitForURL(/\/dmp-form\?done=saved/);
    await expect(seeker.getByText(T.DmpForm.doneSaved)).toBeVisible();
    await expect(seeker.getByTestId("dmp-father")).toHaveText(`E2E ${id} Father`);
    await expect(seeker.getByTestId("dmp-member-row")).toHaveCount(1);
    await expect(seeker.getByTestId("dmp-nid")).toContainText(memberNid.slice(-4));
    await expect(seeker.getByTestId("dmp-nid")).not.toContainText(memberNid);

    await landlord.goto("/en/dashboard/tenants");
    const building = landlord.getByTestId("tenants-building").filter({ hasText: `E2E ${id} House` });
    await building.getByTestId("tenancy-row").first().click();
    await landlord.waitForURL(/\/dashboard\/tenancies\//);
    await expect(landlord.getByTestId("papers-dmp-badge")).toHaveText(T.Papers.badgeFilled);
    await landlord.getByTestId("papers-agreement-edit").click();
    await landlord.waitForURL(/\/agreement\/edit/);
    const terms = landlord.getByTestId("agreement-edit-form");
    await terms.getByTestId("agreement-edit-rent-notice").fill("90");
    await terms.getByTestId("agreement-edit-end-notice").fill("60");
    await terms.getByTestId("agreement-edit-advance-days").fill("30");
    await terms.getByTestId("agreement-edit-own-father").fill(`E2E ${id} Owner Father`);
    await terms.getByTestId("agreement-edit-own-address").fill("House 1, Road 1, Mirpur 10, Dhaka");
    await terms.getByTestId("agreement-edit-save").click();
    await landlord.waitForURL(/\/agreement\?done=saved/);
    await expect(landlord.getByText(T.Agreement.doneSaved)).toBeVisible();
    await expect(landlord.getByTestId("agreement-first-party")).toContainText(`E2E ${id} Owner Father`);
    await expect(landlord.getByTestId("agreement-second-party")).toContainText(`E2E ${id} Father`);
    await expect(landlord.getByTestId("agreement-rent")).toContainText("18,000");

    await landlord.goto(landlord.url().replace(/\/agreement.*$/, "/dmp-form"));
    await expect(landlord.getByTestId("dmp-father")).toHaveText(`E2E ${id} Father`);
    await landlord.getByTestId("paper-nid-toggle").click();
    await landlord.waitForURL(/nid=show/);
    await expect(landlord.getByTestId("dmp-nid")).toHaveText(memberNid);

    await seeker.goto("/en/dashboard/home");
    await expect(seeker.getByTestId("papers-agreement-badge")).toHaveText(T.Papers.badgeReady);
    await seeker.getByTestId("papers-agreement-open").click();
    await seeker.waitForURL(/\/agreement$/);
    await expect(seeker.getByTestId("agreement-term")).toContainText("12");
    await expect(seeker.getByTestId("paper-edit")).toHaveCount(0);
  });

  // H6: the landlord posts a water notice to the building's tenants from
  // Notices; the member reads it and the landlord sees it read. The member
  // then sends a fire alert; the landlord sees the red banner, marks himself
  // safe and closes it as all clear, and the member sees it closed.
  await test.step("the landlord posts a notice, the member sends an emergency alert", async () => {
    await landlord.goto("/en/dashboard/notices");
    const board = landlord.getByTestId("board-building").filter({ hasText: `E2E ${id} House` });
    await board.getByTestId("board-post").click();
    await landlord.waitForURL(/\/dashboard\/notices\/new\?building=/);
    await landlord.getByTestId("notice-kind-water_off").check();
    await landlord.getByTestId("notice-note").fill("The water tank is cleaned.");
    await expect(landlord.getByTestId("notice-reach")).toContainText("1 tenant");
    await landlord.getByTestId("notice-submit").click();
    await landlord.waitForURL(/\/dashboard\/notices\/[0-9a-f-]{36}\?done=posted/);
    await expect(landlord.getByText(T.Board.donePosted)).toBeVisible();
    const noticeUrl = landlord.url().replace(/\?.*$/, "");

    await seeker.goto("/en/dashboard/notices");
    const home = seeker.getByTestId("board-building").filter({ hasText: `E2E ${id} House` });
    const row = home.getByTestId("notice-row").first();
    await expect(row).toContainText(T.Board.cutHeading.water_off);
    await expect(row).toContainText(T.Board.unread);
    await row.click();
    await seeker.waitForURL(/\/dashboard\/notices\/[0-9a-f-]{36}$/);
    await expect(seeker.getByTestId("notice-text")).toHaveText("The water tank is cleaned.");
    // Opening it marks it read in the background; the landlord sees it after a reload.
    await expect(async () => {
      await landlord.goto(noticeUrl);
      await expect(landlord.getByTestId("notice-read-summary")).toHaveText("Read by 1 of 1", { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });

    await seeker.goto("/en/dashboard/notices");
    await home.getByTestId("board-alert").click();
    await seeker.waitForURL(/\/dashboard\/alerts\/new\?building=/);
    await seeker.getByTestId("alert-kind-fire").check();
    await seeker.getByTestId("alert-place").fill("Kitchen of 2A");
    seeker.once("dialog", (d) => d.accept());
    await seeker.getByTestId("alert-send").click();
    await seeker.waitForURL(/\/dashboard\/alerts\/[0-9a-f-]{36}\?done=sent/);
    await expect(seeker.getByTestId("alert-card")).toHaveAttribute("data-state", "open");
    const alertUrl = seeker.url().replace(/\?.*$/, "");

    await landlord.goto("/en/dashboard");
    const banner = landlord.getByTestId("alert-banner-item").filter({ hasText: `E2E ${id} House` });
    await expect(banner).toContainText(T.Enums.alertKind.fire);
    await banner.click();
    await landlord.waitForURL(/\/dashboard\/alerts\/[0-9a-f-]{36}$/);
    await expect(landlord.getByTestId("alert-place-text")).toHaveText("Kitchen of 2A");
    await landlord.getByTestId("alert-safe-button").click();
    await expect(landlord.getByTestId("alert-safe-done")).toBeVisible();
    await landlord.getByTestId("alert-close-all_clear").check();
    await landlord.getByTestId("alert-close-submit").click();
    await landlord.waitForURL(/\?done=closed/);
    await expect(landlord.getByTestId("alert-card")).toHaveAttribute("data-state", "all_clear");

    await seeker.goto(alertUrl);
    await expect(seeker.getByTestId("alert-state")).toHaveText(T.Enums.alertState.all_clear);
    await expect(seeker.getByTestId("alert-banner")).toHaveCount(0);
  });

  await landlord.context().close();
  await seeker.context().close();
});

