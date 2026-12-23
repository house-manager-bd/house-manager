// Database types for the tables created so far (F1 to F9).
// Once the Supabase CLI is linked, regenerate this file with:
//   npx supabase gen types typescript --linked > src/types/database.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AppLocale = "bn" | "en";
export type AppMode = "seek" | "host";
export type GasType = "titas_line" | "lpg" | "none";
export type ManagerRole = "owner" | "caretaker";
export type UnitKind = "flat" | "room" | "mess_room";
export type UnitStatus = "vacant" | "listed" | "occupied";
export type Furnishing = "unfurnished" | "semi_furnished" | "furnished";
export type NearbyKind = "metro" | "bus_stop" | "market" | "school" | "hospital" | "mosque" | "park";
export type ListingType = "flat" | "room" | "sublet" | "mess_seat";
export type PostedAs = "owner" | "caretaker" | "tenant_sublet";
export type ListingStatus =
  | "draft"
  | "pending_review"
  | "active"
  | "rented"
  | "expired"
  | "rejected"
  | "hidden";
export type ElectricityBilling = "prepaid" | "postpaid" | "included";
export type ReportReason =
  | "broker"
  | "fake"
  | "already_rented"
  | "wrong_info"
  | "discriminatory"
  | "offensive"
  | "other";
export type ReportStatus = "open" | "upheld" | "dismissed";
export type ModerationAction = "approve" | "reject" | "hide" | "restore" | "auto_hide" | "ban" | "unban";
/** Why an ad went to the review queue (F5). */
export type ListingFlag =
  | "new_member"
  | "was_rejected"
  | "photo_reused"
  | "phone_many_ads"
  | "phone_other_member"
  | "banned_words"
  | "phone_in_text"
  | "rent_outlier";
/** Plan section 1.4. offered and confirmed since F8. */
export type RequestStatus =
  | "pending"
  | "shortlisted"
  | "offered"
  | "confirmed"
  | "declined"
  | "withdrawn"
  | "expired";
export type HouseholdType = "family" | "bachelor_male" | "bachelor_female";
/** filled is also used by F8 when the place goes to someone else. */
export type DeclineReason = "filled" | "household" | "move_in" | "other";
export type WaterBilling = "included" | "tenant_pays";
/** F8: a confirmed tenant in a unit. ended and cancelled come with House Manage. */
export type TenancyStatus = "active" | "ended" | "cancelled";
export type GasBilling = "included" | "tenant_pays";

export type HouseRules = {
  pets?: boolean;
  smoking?: boolean;
  guests_overnight?: boolean;
  gate_closing_time?: string | null;
  rooftop_use?: boolean;
  notes?: string | null;
};

type LocationRow = { id: number; name_en: string; name_bn: string };

type Table<Row, Insert = never, Update = never> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type ProfileRow = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  preferred_locale: AppLocale;
  default_mode: AppMode | null;
  is_admin: boolean;
  trust_level: number;
  is_banned: boolean;
  created_at: string;
  updated_at: string;
};

export type BuildingRow = {
  id: string;
  created_by: string;
  owner_id: string | null;
  name: string;
  area_id: number;
  landmark: string | null;
  approx_lat: number;
  approx_lng: number;
  total_floors: number | null;
  gas: GasType;
  amenities: string[];
  house_rules: HouseRules;
  created_at: string;
  updated_at: string;
};

export type BuildingPrivateRow = {
  building_id: string;
  road_address: string;
  house_no: string | null;
  exact_lat: number;
  exact_lng: number;
  offset_lat: number;
  offset_lng: number;
};

export type UnitRow = {
  id: string;
  building_id: string;
  label: string;
  unit_kind: UnitKind;
  floor_no: number | null;
  size_sqft: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  balconies: number | null;
  facing: string | null;
  furnishing: Furnishing;
  capacity: number;
  status: UnitStatus;
  created_at: string;
  updated_at: string;
};

type UnitEditable = Partial<
  Pick<
    UnitRow,
    | "label"
    | "unit_kind"
    | "floor_no"
    | "size_sqft"
    | "bedrooms"
    | "bathrooms"
    | "balconies"
    | "facing"
    | "furnishing"
    | "capacity"
  >
>;

export type ListingRow = {
  id: string;
  unit_id: string;
  posted_by: string;
  posted_as: PostedAs;
  owner_name: string | null;
  sublet_consent: boolean;
  listing_type: ListingType;
  tenant_types: string[];
  title: string | null;
  description: string | null;
  open_slots: number;
  max_occupants: number | null;
  monthly_rent: number | null;
  rent_negotiable: boolean;
  advance_months: number | null;
  service_charge: number | null;
  electricity: ElectricityBilling | null;
  water: WaterBilling | null;
  gas_bill: GasBilling | null;
  other_charges: string | null;
  extra_rules: string | null;
  agreement_required: boolean;
  dmp_form_required: boolean;
  available_from: string | null;
  status: ListingStatus;
  rejection_reason: string | null;
  published_at: string | null;
  expires_at: string | null;
  is_featured: boolean;
  featured_until: string | null;
  view_count: number;
  /** Title and description in compact form for keyword search (F4). Filled by the database. */
  search_text: string;
  /** When the ad was last sent in, to go live or to the review queue (F5). */
  submitted_at: string | null;
  /** F10: set while the poster has paused a live ad (not in search, no new requests). */
  paused_at: string | null;
  /** F10: when the poster was told the ad expires in 3 days. */
  expiry_reminded_at: string | null;
  /** F10: the rented or expired ad this draft was re-listed from. */
  relisted_from: string | null;
  created_at: string;
  updated_at: string;
};

export type ListingEditable = Partial<
  Pick<
    ListingRow,
    | "owner_name"
    | "sublet_consent"
    | "listing_type"
    | "tenant_types"
    | "title"
    | "description"
    | "open_slots"
    | "max_occupants"
    | "monthly_rent"
    | "rent_negotiable"
    | "advance_months"
    | "service_charge"
    | "electricity"
    | "water"
    | "gas_bill"
    | "other_charges"
    | "extra_rules"
    | "agreement_required"
    | "available_from"
  >
>;

export type ListingPhotoRow = {
  id: string;
  listing_id: string;
  storage_path: string;
  sort_order: number;
  is_cover: boolean;
  width: number | null;
  height: number | null;
  content_hash: string | null;
  created_at: string;
};

export type ReportRow = {
  id: string;
  listing_id: string;
  reporter_id: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
};

export type ModerationActionRow = {
  id: string;
  admin_id: string | null;
  listing_id: string | null;
  user_id: string | null;
  action: ModerationAction;
  note: string | null;
  created_at: string;
};

export type ListingFlagRow = {
  listing_id: string;
  flag: ListingFlag;
  detail: { [key: string]: Json | undefined };
  created_at: string;
};

/** One row of public.admin_list_users() (admins only). */
export type AdminUserRow = {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  trust_level: number;
  is_admin: boolean;
  is_banned: boolean;
  live_ads: number;
  total_ads: number;
  upheld_reports: number;
  total_count: number;
};

export type RentalRequestRow = {
  id: string;
  listing_id: string;
  tenant_id: string;
  status: RequestStatus;
  household_type: HouseholdType;
  members_count: number;
  occupation: string;
  move_in_date: string;
  message: string | null;
  offer_expires_at: string | null;
  decline_reason: DeclineReason | null;
  decline_note: string | null;
  shortlisted_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  /** F8: the offer (valid until offer_expires_at). */
  offered_at: string | null;
  offered_by: string | null;
  offer_rent: number | null;
  offer_advance: number | null;
  offer_start_date: string | null;
  offer_note: string | null;
  confirmed_at: string | null;
};

/** Offer fields shared by the read functions (F8). */
type OfferFields = Pick<
  RentalRequestRow,
  "offered_at" | "offer_expires_at" | "offer_rent" | "offer_advance" | "offer_start_date" | "confirmed_at"
>;

/** F8: a confirmed tenant in a unit (plan section 1.9). Created only by accept_offer. */
export type TenancyRow = {
  id: string;
  unit_id: string;
  listing_id: string;
  request_id: string;
  landlord_id: string;
  tenant_id: string;
  members_count: number;
  start_date: string;
  monthly_rent: number;
  advance_amount: number;
  status: TenancyStatus;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
  /** H1: when (Dhaka date) and why it ended, and who on the landlord side ended it. */
  ended_on: string | null;
  end_reason: TenancyEndReason | null;
  end_note: string | null;
  ended_by: string | null;
};

/** H1: why a tenancy ended (public.tenancies.end_reason). */
export type TenancyEndReason =
  | "moved_out"
  | "agreement_ended"
  | "mutual"
  | "unpaid_rent"
  | "owner_needs"
  | "rule_breach"
  | "never_moved_in"
  | "other";

/** H1: one row of public.managed_tenancies() (the Tenants page). */
export type ManagedTenancyRow = {
  id: string;
  status: TenancyStatus;
  request_id: string;
  listing_id: string;
  listing_title: string | null;
  listing_type: ListingType;
  building_id: string;
  building_name: string;
  area_id: number;
  unit_id: string;
  unit_label: string;
  unit_kind: UnitKind;
  floor_no: number | null;
  tenant_id: string;
  tenant_name: string;
  tenant_avatar: string | null;
  members_count: number;
  household_type: HouseholdType;
  start_date: string;
  monthly_rent: number;
  advance_amount: number;
  created_at: string;
  ended_on: string | null;
  end_reason: TenancyEndReason | null;
};

/** H1: one row of public.my_tenancies() (My home). */
export type MyTenancyRow = {
  id: string;
  status: TenancyStatus;
  request_id: string;
  listing_id: string;
  listing_title: string | null;
  listing_type: ListingType;
  building_id: string;
  building_name: string;
  area_id: number;
  unit_label: string;
  unit_kind: UnitKind;
  landlord_name: string | null;
  members_count: number;
  start_date: string;
  monthly_rent: number;
  created_at: string;
  ended_on: string | null;
  cover_path: string | null;
};

/** H1: public.tenancy_info(), one tenancy's page for the tenant or the landlord side. */
export type TenancyInfoRow = {
  id: string;
  status: TenancyStatus;
  my_side: "tenant" | "landlord";
  request_id: string;
  listing_id: string;
  listing_title: string | null;
  listing_type: ListingType;
  listing_status: ListingStatus;
  posted_as: PostedAs;
  extra_rules: string | null;
  cover_path: string | null;
  unit_id: string;
  unit_label: string;
  unit_kind: UnitKind;
  floor_no: number | null;
  unit_status: UnitStatus;
  building_id: string;
  building_name: string;
  area_id: number;
  landmark: string | null;
  house_no: string | null;
  road_address: string | null;
  house_rules: HouseRules | null;
  landlord_id: string;
  landlord_name: string | null;
  landlord_avatar: string | null;
  /** For the tenant: the ad's contact number (as on the request page since F8). */
  landlord_phone: string | null;
  tenant_id: string;
  tenant_name: string | null;
  tenant_avatar: string | null;
  /** For the landlord side: the tenant's mobile number. */
  tenant_phone: string | null;
  household_type: HouseholdType;
  occupation: string;
  members_count: number;
  start_date: string;
  monthly_rent: number;
  advance_amount: number;
  created_at: string;
  ended_on: string | null;
  end_reason: TenancyEndReason | null;
  end_note: string | null;
  ended_at: string | null;
  ended_by_name: string | null;
  /** The landlord side can end it (active, and the member is not suspended). */
  can_end: boolean;
  /** Ended, and the ad can be re-listed now (F10 Re-list). */
  can_relist: boolean;
};

/** H2: how a rent payment was made (public.rent_payments.method). */
export type PaymentMethod = "cash" | "bkash" | "nagad" | "rocket" | "bank" | "other";
/** H2: rent for a month, or the advance agreed in the offer. */
export type PaymentKind = "rent" | "advance";

/** H2: one row of public.tenancy_rent_payments(): a receipt of one tenancy, newest first. */
export type RentPaymentRow = {
  id: string;
  receipt_no: number;
  kind: PaymentKind;
  /** YYYY-MM-01 for rent, null for the advance. */
  for_month: string | null;
  amount: number;
  paid_on: string;
  method: PaymentMethod;
  reference: string | null;
  received_by_name: string;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
  /** H4: the month's lines when the receipt was made (rent receipts since H4). */
  month_lines?: ReceiptMonthLine[] | null;
};

/** H2: public.rent_receipt_info(), one receipt's page for the tenant or the landlord side. */
export type RentReceiptInfoRow = {
  id: string;
  receipt_no: number;
  kind: PaymentKind;
  for_month: string | null;
  amount: number;
  paid_on: string;
  method: PaymentMethod;
  reference: string | null;
  /** As written on the receipt when it was made. */
  landlord_name: string;
  received_by_name: string;
  tenant_name: string;
  building_name: string;
  unit_label: string;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
  voided_by_name: string | null;
  my_side: "tenant" | "landlord";
  tenancy_id: string;
  request_id: string;
  tenancy_status: TenancyStatus;
  monthly_rent: number;
  listing_type: ListingType;
  posted_as: PostedAs;
  /** The building's address as it is now. */
  area_id: number;
  floor_no: number | null;
  house_no: string | null;
  road_address: string | null;
  /** The landlord side can void it (not void yet, and the member is not suspended). */
  can_void: boolean;
};

/** H4: what a bill line is for (public.rent_charges.kind). A discount is taken off the month. */
export type ChargeKind = "electricity" | "gas" | "water" | "service_charge" | "other" | "discount";

/** H4: one bill or discount on one month of a tenancy (public.rent_charges). */
export type RentChargeRow = {
  id: string;
  tenancy_id: string;
  /** YYYY-MM-01. */
  for_month: string;
  kind: ChargeKind;
  /** Typed name, only for "other" and "discount". */
  label: string | null;
  /** Always positive; a discount is subtracted. */
  amount: number;
  created_by: string | null;
  created_at: string;
  removed_at: string | null;
  removed_by: string | null;
};

/** H4: a new monthly rent from a month on (public.rent_changes). */
export type RentChangeRow = {
  id: string;
  tenancy_id: string;
  from_month: string;
  monthly_rent: number;
  created_by: string | null;
  created_at: string;
};

/** H4: the agreed due day of a tenancy (public.rent_due_days); no row means the Act's 15th of the next month. */
export type RentDueDayRow = {
  tenancy_id: string;
  due_day: number;
  /** Day due_day of the next month (true) or of the same month (false). */
  next_month: boolean;
  updated_by: string | null;
  updated_at: string;
};

/** H5: the DMP tenant form's choices (public.tenant_dmp_forms). */
export type MaritalStatus = "single" | "married" | "widowed" | "divorced";
export type Religion = "islam" | "hinduism" | "buddhism" | "christianity" | "other";
/** H5: who pays a utility in the agreement (public.tenancy_agreements). */
export type UtilityPayer = "tenant" | "landlord";
export type UtilityPayerOrNone = UtilityPayer | "none";

/** H5: a family or mess member who lives with the tenant (DMP form item 11). */
export type DmpMember = { name: string; age: number; occupation: string | null; phone: string | null };

/** H5: the rest of the DMP tenant registration form, as the tenant filled it in. */
export type DmpFormRow = {
  tenancy_id: string;
  father_name: string;
  birth_date: string;
  marital_status: MaritalStatus;
  religion: Religion | null;
  education: string | null;
  occupation: string;
  workplace: string | null;
  email: string | null;
  emergency_name: string;
  emergency_relation: string;
  emergency_phone: string;
  emergency_address: string;
  members: DmpMember[];
  worker_name: string | null;
  worker_phone: string | null;
  worker_address: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  driver_address: string | null;
  prev_landlord_name: string | null;
  prev_landlord_phone: string | null;
  prev_address: string | null;
  leave_reason: string | null;
  created_at: string;
  updated_at: string;
};

/** H5: the terms the landlord side typed for the rental agreement. */
export type AgreementRow = {
  tenancy_id: string;
  term_months: number;
  rent_notice_days: number | null;
  end_notice_days: number | null;
  advance_return_days: number | null;
  electricity_by: UtilityPayer;
  electricity_meter: string | null;
  gas_by: UtilityPayerOrNone;
  water_by: UtilityPayer;
  service_by: UtilityPayerOrNone;
  service_amount: number | null;
  furnishings: string | null;
  extra_terms: string | null;
  created_at: string;
  updated_at: string;
};

/** H5: one row of public.tenancy_papers(): both papers and what they print, for the tenancy's two sides. */
export type TenancyPapersRow = {
  my_side: "tenant" | "landlord";
  dmp: DmpFormRow | null;
  agreement: AgreementRow | null;
  unit_size_sqft: number | null;
  unit_bedrooms: number | null;
  unit_furnishing: Furnishing;
  /** The ad's contact number. */
  ad_phone: string | null;
  /** The owner named on a caretaker's ad. */
  ad_owner_name: string | null;
  ad_electricity: ElectricityBilling | null;
  ad_water: WaterBilling | null;
  ad_gas: GasBilling | null;
  ad_service_charge: number | null;
  /** H4: the agreed due day (null: the Act's 15th of the next month). */
  due_day: number | null;
  due_next_month: boolean | null;
  /** F8: what the tenant shared on accepting (NID still encrypted). */
  tenant_nid_encrypted: string | null;
  tenant_nid_last4: string | null;
  tenant_permanent_address: string | null;
  tenant_photo_path: string | null;
  tenant_phone: string | null;
  /** The ad's poster is the agreement's first party (posted as owner or subletting tenant). */
  first_party_is_poster: boolean;
  /** The caller is that first party, so they type their own details. */
  first_party_is_me: boolean;
  first_party_father_name: string | null;
  first_party_nid_encrypted: string | null;
  first_party_nid_last4: string | null;
  first_party_address: string | null;
  /** The tenant of an active tenancy, not suspended. */
  can_edit_dmp: boolean;
  /** The landlord side of an active tenancy, not suspended. */
  can_edit_agreement: boolean;
};

/** H4: one line of a receipt's month, as written when the receipt was made. */
export type ReceiptMonthLine = { kind: "rent" | ChargeKind; label: string | null; amount: number };

/** H4: what a rent receipt covered (public.rent_payments columns; empty on H2 receipts and the advance). */
export type ReceiptBreakdown = {
  month_total: number | null;
  paid_before: number | null;
  month_lines: ReceiptMonthLine[] | null;
};

/** H2 and H4: public.rent_payments as the two sides read it. */
export type RentPaymentTableRow = RentPaymentRow &
  ReceiptBreakdown & {
    tenancy_id: string;
    building_id: string;
    landlord_name: string;
    tenant_name: string;
    building_name: string;
    unit_label: string;
    recorded_by: string | null;
    voided_by: string | null;
  };

/** H4: one row of public.managed_rent_buildings(): a building the member manages and its units. */
/** H6: what a notice is about. */
export type NoticeKind = "general" | "water_off" | "power_off" | "gas_off" | "rent_change";
/** H6: who a notice reached: the whole building, chosen units, or one tenancy (rent change). */
export type NoticeAudience = "building" | "units" | "tenancy";
/** H6: what an emergency alert is about. */
export type AlertKind =
  | "fire"
  | "gas_leak"
  | "electrical"
  | "flooding"
  | "break_in"
  | "medical"
  | "lift_stuck"
  | "other";
/** H6: how an alert was closed. */
export type AlertCloseKind = "all_clear" | "false_alarm";
/** H6: an alert's state; timed_out: nobody closed it within 24 hours. */
export type AlertState = "open" | AlertCloseKind | "timed_out";
export type BoardSide = "landlord" | "tenant";

/** H6: one row of public.my_board_buildings(). */
export type BoardBuildingRow = {
  building_id: string;
  building_name: string;
  area_id: number;
  my_side: BoardSide;
  /** The units the caller rents there (tenants only). */
  unit_labels: string[] | null;
  tenants_count: number;
  open_alerts: number;
  unread_notices: number;
  can_post: boolean;
};

/** H6: one row of public.building_notice_list(). The counts and units are for the landlord side only. */
export type NoticeListRow = {
  id: string;
  kind: NoticeKind;
  title: string | null;
  body: string | null;
  starts_at: string | null;
  ends_at: string | null;
  audience: NoticeAudience;
  unit_labels: string[] | null;
  tenancy_id: string | null;
  rent_unit_label: string | null;
  from_month: string | null;
  new_rent: number | null;
  old_rent: number | null;
  posted_by_name: string | null;
  created_at: string;
  removed_at: string | null;
  my_read_at: string | null;
  recipients_total: number | null;
  recipients_read: number | null;
};

/** H6: public.notice_info(): one notice for its page. */
export type NoticeInfoRow = Omit<NoticeListRow, "my_read_at"> & {
  building_id: string;
  building_name: string;
  area_id: number;
  rent_tenant_name: string | null;
  notice_days_agreed: number | null;
  removed_by_name: string | null;
  my_side: BoardSide;
  my_read_at: string | null;
  my_tenancy_id: string | null;
  can_remove: boolean;
};

/** H6: one row of public.notice_readers(). */
export type NoticeReaderRow = {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  unit_label: string;
  tenancy_status: TenancyStatus;
  read_at: string | null;
};

/** H6: one row of public.notice_form_tenancies(). */
export type NoticeFormTenancyRow = {
  tenancy_id: string;
  unit_id: string;
  unit_label: string;
  floor_no: number | null;
  tenant_name: string;
  rent_now: number;
  start_month: string;
  last_paid_month: string | null;
  rent_notice_days: number | null;
};

/** H6: public.alert_info(): one emergency alert for its page. */
export type AlertInfoRow = {
  id: string;
  building_id: string;
  building_name: string;
  area_id: number;
  kind: AlertKind;
  place: string | null;
  note: string | null;
  raised_by_name: string | null;
  raised_unit_label: string | null;
  raised_by_me: boolean;
  created_at: string;
  state: AlertState;
  closed_at: string | null;
  closed_by_name: string | null;
  close_note: string | null;
  my_side: BoardSide;
  is_member: boolean;
  my_safe_at: string | null;
  members_total: number;
  members_safe: number;
  can_close: boolean;
};

/** H6: one row of public.alert_members(). phone: tenants' numbers, for the landlord side only. */
export type AlertMemberRow = {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  side: BoardSide;
  unit_label: string | null;
  safe_at: string | null;
  phone: string | null;
  is_me: boolean;
};

/** H6: one row of public.building_alert_list(). */
export type AlertListRow = {
  id: string;
  kind: AlertKind;
  state: AlertState;
  created_at: string;
  raised_by_name: string | null;
  raised_unit_label: string | null;
  members_total: number;
  members_safe: number;
};

/** H6: one row of public.my_open_alerts() (the red banner). */
export type OpenAlertRow = {
  id: string;
  building_id: string;
  building_name: string;
  kind: AlertKind;
  raised_by_name: string | null;
  raised_unit_label: string | null;
  raised_by_me: boolean;
  created_at: string;
  my_safe_at: string | null;
};

export type ManagedRentBuildingRow = {
  building_id: string;
  building_name: string;
  area_id: number;
  units_total: number;
  units_occupied: number;
  units_free: number;
};

/** H3: what a maintenance request is about (public.maintenance_requests.category). */
export type MaintenanceCategory =
  | "plumbing"
  | "water"
  | "electrical"
  | "gas"
  | "doors_windows"
  | "walls_roof"
  | "lift_generator"
  | "pests"
  | "common_area"
  | "other";
export type MaintenancePriority = "normal" | "urgent";
/** H3: open, then in progress, done or declined (the landlord side), or withdrawn (the tenant, while open). */
export type MaintenanceStatus = "open" | "in_progress" | "done" | "declined" | "withdrawn";
/** H3: what the landlord side can set (in_progress again means a progress note). */
export type MaintenanceAnswer = "in_progress" | "done" | "declined";

/** H3: one row of public.tenancy_maintenance_requests(): a tenancy's requests, newest first. */
export type MaintenanceRow = {
  id: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  description: string;
  photo_count: number;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
};

/** H3: one row of public.managed_maintenance_requests(), the landlord side's Maintenance page. */
export type ManagedMaintenanceRow = MaintenanceRow & {
  tenancy_id: string;
  tenancy_status: TenancyStatus;
  building_id: string;
  building_name: string;
  area_id: number;
  unit_label: string;
  tenant_name: string | null;
  tenant_avatar: string | null;
};

/** H3: public.managed_maintenance_counts(). new: nobody answered yet; open: open or in progress. */
export type MaintenanceCounts = { new_count: number; open_count: number; urgent_count: number };

/** H3: public.maintenance_info(), one request's page for the tenant or the landlord side. */
export type MaintenanceInfoRow = {
  id: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  description: string;
  /** <tenant id>/<request id>/<file> in the private maintenance-photos bucket. */
  photo_paths: string[];
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  my_side: "tenant" | "landlord";
  tenancy_id: string;
  tenancy_status: TenancyStatus;
  request_id: string;
  listing_type: ListingType;
  building_id: string;
  building_name: string;
  area_id: number;
  unit_label: string;
  floor_no: number | null;
  raised_by_name: string | null;
  tenant_name: string | null;
  tenant_avatar: string | null;
  /** Only for the landlord side. */
  tenant_phone: string | null;
  /** The landlord side can answer (open or in progress, and the member is not suspended). */
  can_update: boolean;
  /** The tenant can withdraw (still open). */
  can_withdraw: boolean;
};

/** H3: one row of public.maintenance_request_updates(), oldest first. */
export type MaintenanceUpdateRow = {
  id: string;
  status: Exclude<MaintenanceStatus, "open">;
  note: string | null;
  by_name: string | null;
  by_side: "tenant" | "landlord";
  created_at: string;
};

/** F8: what a seeker shares on accepting an offer. Only the tenant and the landlord side read it. */
export type TenantVerificationRow = {
  request_id: string;
  tenant_id: string;
  /** v1:<iv>:<ciphertext>:<tag>; only the app server can read it (lib/crypto/nid.ts). */
  nid_encrypted: string;
  nid_last4: string;
  photo_path: string;
  permanent_address: string;
  consent_at: string;
  created_at: string;
};

/** One row of public.my_requests(): the seeker's request with a summary of the ad (F6). */
export type MyRequestRow = Pick<
  RentalRequestRow,
  | "id"
  | "listing_id"
  | "status"
  | "household_type"
  | "members_count"
  | "occupation"
  | "move_in_date"
  | "message"
  | "decline_reason"
  | "decline_note"
  | "shortlisted_at"
  | "closed_at"
  | "created_at"
> &
  OfferFields & {
  listing_title: string | null;
  listing_type: ListingType;
  listing_status: ListingStatus;
  monthly_rent: number | null;
  area_id: number;
  landmark: string | null;
  cover_path: string | null;
  poster_name: string | null;
  posted_as: PostedAs;
  /** F7: messages on this request, and how many the seeker has not read. */
  message_count: number;
  unread_count: number;
};

/** One row of public.request_inbox(): an ad the landlord manages, with request counts (F6). */
export type InboxRow = {
  listing_id: string;
  listing_title: string | null;
  listing_type: ListingType;
  listing_status: ListingStatus;
  monthly_rent: number | null;
  /** F8: places left on the ad (seats for a mess, otherwise 1, and 0 once rented). */
  open_slots: number;
  unit_label: string;
  building_name: string;
  area_id: number;
  cover_path: string | null;
  pending_count: number;
  /** Shortlisted requests, including live offers. */
  shortlisted_count: number;
  /** F8: live offers waiting for an answer, and confirmed tenants. */
  offered_count: number;
  confirmed_count: number;
  /** Declined, withdrawn and expired. */
  closed_count: number;
  last_request_at: string;
  /** F7: seekers' messages on this ad's requests that nobody on the landlord side has read. */
  unread_count: number;
};

/** Which side of a request the signed-in member is on (F7). */
export type ThreadSide = "seeker" | "landlord";

/** Why a member cannot write in a thread right now (public.message_send_block, F7). */
export type MessageSendBlock =
  | "not_authenticated"
  | "not_allowed"
  | "banned"
  | "thread_closed"
  | "thread_paused"
  | "member_banned"
  | "wait_for_reply";

export type MessageRow = {
  id: string;
  request_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

/** One row of public.thread_info(): the thread page's header (F7). */
export type ThreadInfoRow = Pick<
  RentalRequestRow,
  | "id"
  | "listing_id"
  | "tenant_id"
  | "status"
  | "household_type"
  | "members_count"
  | "occupation"
  | "move_in_date"
  | "message"
  | "decline_reason"
  | "decline_note"
  | "shortlisted_at"
  | "closed_at"
  | "created_at"
  | "offer_note"
> &
  OfferFields & {
  my_side: ThreadSide;
  listing_title: string | null;
  listing_type: ListingType;
  listing_status: ListingStatus;
  monthly_rent: number | null;
  advance_months: number | null;
  /** Places left on the ad. */
  open_slots: number;
  /** Places this request takes (its people for a mess, otherwise 1). */
  seats_needed: number;
  /** Places held by other live offers on the ad; only for the landlord side. */
  seats_offered: number | null;
  area_id: number;
  cover_path: string | null;
  poster_id: string | null;
  poster_name: string | null;
  poster_avatar: string | null;
  posted_as: PostedAs;
  seeker_name: string;
  seeker_avatar: string | null;
  seeker_since: string;
  seeker_banned: boolean;
  /** Only for the landlord side, once the seeker is shortlisted. */
  seeker_phone: string | null;
  send_block: MessageSendBlock | null;
  /** The seeker's messages left before the landlord side answers; null when there is no limit. */
  messages_left: number | null;
  /** F8, once confirmed: the tenancy, the unit and its exact address. */
  tenancy_id: string | null;
  unit_label: string | null;
  road_address: string | null;
  house_no: string | null;
  /** The ad's contact number, for the confirmed tenant only. */
  landlord_phone: string | null;
};

/** One row of public.message_threads(): the Messages page (F7). */
export type MessageThreadRow = {
  request_id: string;
  my_side: ThreadSide;
  request_status: RequestStatus;
  listing_id: string;
  listing_title: string | null;
  listing_type: ListingType;
  listing_status: ListingStatus;
  other_name: string | null;
  other_avatar: string | null;
  last_body: string;
  last_from_me: boolean;
  last_at: string;
  unread_count: number;
};

/** One row of public.listing_thread_counts() (F7). */
export type ThreadCountRow = {
  request_id: string;
  message_count: number;
  unread_count: number;
  last_message_at: string;
};

/** One row of public.search_listings(): only what a visitor may see. */
export type SearchListingRow = {
  id: string;
  title: string | null;
  listing_type: ListingType;
  tenant_types: string[];
  monthly_rent: number | null;
  rent_negotiable: boolean;
  open_slots: number;
  available_from: string | null;
  published_at: string | null;
  area_id: number;
  landmark: string | null;
  approx_lat: number;
  approx_lng: number;
  gas: GasType;
  amenities: string[];
  unit_kind: UnitKind;
  bedrooms: number | null;
  bathrooms: number | null;
  size_sqft: number | null;
  furnishing: Furnishing;
  cover_path: string | null;
  photo_count: number;
  total_count: number;
};

/** F9: what a notification is about (public.notifications.type). */
export type NotificationType =
  | "request_new"
  | "request_shortlisted"
  | "request_declined"
  | "offer_received"
  | "offer_taken_back"
  | "offer_accepted"
  | "offer_turned_down"
  | "offer_expired"
  | "ad_approved"
  | "ad_rejected"
  | "ad_hidden"
  | "ad_restored"
  // F10
  | "ad_expiring"
  | "ad_expired"
  | "request_expired"
  | "caretaker_invited"
  | "caretaker_joined"
  | "caretaker_declined"
  | "caretaker_removed"
  | "caretaker_left"
  // F11
  | "viewing_booked"
  | "viewing_cancelled"
  | "viewing_reminder"
  | "viewing_slots_added"
  // H1
  | "tenancy_ended"
  // H2
  | "rent_received"
  | "rent_receipt_voided"
  // H3
  | "maintenance_new"
  | "maintenance_updated"
  // H4
  | "rent_dues_changed"
  | "rent_due_reminder"
  // H5
  | "tenancy_papers"
  // H6
  | "building_notice"
  | "building_alert"
  // Admin review alerts
  | "ad_needs_review";

/** What the triggers copy into a notification at that moment (F9). Each type uses some of it. */
export type NotificationData = {
  title?: string | null;
  listing_type?: ListingType;
  member_name?: string | null;
  members_count?: number;
  household_type?: HouseholdType;
  rent?: number;
  expires_at?: string;
  reason?: DeclineReason;
  /** offer_expired and request_expired (F10): whose notification it is. */
  side?: ThreadSide;
  /** F10 caretaker notifications: the building (title holds its name). */
  building_id?: string;
  /** F11 viewing notifications: the visit's time. */
  starts_at?: string;
  ends_at?: string;
  /** viewing_booked: the member moved an earlier visit to this time. */
  changed?: boolean;
  /** viewing_cancelled: who cancelled. */
  by?: "member" | "landlord";
  /** H1 tenancy_ended: the unit, the last day, the reason code and the tenancy (title holds the building's name). */
  unit_label?: string;
  ended_on?: string;
  end_reason?: TenancyEndReason;
  tenancy_id?: string;
  /** H2 rent_received and rent_receipt_voided (rent holds the amount, title the building's name). */
  kind?: PaymentKind;
  month?: string | null;
  receipt_no?: number;
  receipt_id?: string;
  /** H3 maintenance_new and maintenance_updated (title holds the building's name, unit_label the unit). */
  category?: MaintenanceCategory;
  priority?: MaintenancePriority;
  /** maintenance_updated: the new status; changed is false for a progress note. */
  status?: MaintenanceAnswer;
  maintenance_id?: string;
  /** H4 rent_dues_changed: what changed (month holds the month, rent the month's new total or the new rent). */
  change?: "bills_added" | "bill_removed" | "rent_changed" | "due_day";
  /** bills_added: how many lines. */
  count?: number;
  /** due_day: the new day (null: back to the Act's 15th of the next month). */
  due_day?: number | null;
  next_month?: boolean;
  /** H4 rent_due_reminder: the day the month is due by (rent holds what is still due). */
  due_by?: string;
  /** H5 tenancy_papers: which paper (changed above is false the first time). */
  paper?: "dmp_form" | "agreement";
  /**
   * H6 building_notice: the notice and its kind (title holds the building's name,
   * building_id the building; starts_at and ends_at a cut's times; a rent change has
   * unit_label, rent, month and tenancy_id).
   */
  notice_id?: string;
  notice_kind?: NoticeKind;
  /** H6 building_alert: the alert, its kind, raised or closed (unit_label: the sender's unit). */
  alert_id?: string;
  alert_kind?: AlertKind;
  state?: "raised" | "closed";
  close_kind?: AlertCloseKind;
};

export type NotificationRow = {
  id: string;
  user_id: string;
  type: NotificationType;
  request_id: string | null;
  listing_id: string | null;
  data: NotificationData;
  read_at: string | null;
  created_at: string;
};

/** One row of public.claim_notification_emails(): an email for the server to send (F9). */
export type NotificationEmailRow = {
  notification_id: string;
  email: string;
  full_name: string;
  locale: AppLocale;
  type: NotificationType;
  data: NotificationData;
  request_id: string | null;
  listing_id: string | null;
  created_at: string;
};

/** F10: one row of public.my_saved_listings(). Card columns are empty unless the ad is live or paused. */
export type SavedListingState = "active" | "paused" | "rented" | "closed";
type Nullable<T> = { [K in keyof T]: T[K] | null };
export type SavedListingRow = Nullable<Omit<SearchListingRow, "total_count" | "id">> & {
  listing_id: string;
  saved_at: string;
  state: SavedListingState;
};

/** F10: one row of public.building_team(): a manager, or (for owners) a waiting invitation. */
export type BuildingTeamRow = {
  kind: "member" | "invite";
  user_id: string | null;
  invite_id: string | null;
  full_name: string | null;
  avatar_url: string | null;
  role: ManagerRole;
  email: string | null;
  is_creator: boolean;
  created_at: string;
};

/** F10: one row of public.my_building_invites(). */
export type MyBuildingInviteRow = {
  id: string;
  building_id: string;
  building_name: string;
  area_id: number;
  inviter_name: string;
  inviter_avatar: string | null;
  created_at: string;
};

/** F10: what admin_run_scheduled_jobs() did. */
export type ScheduledJobsResult = {
  offers_expired: number;
  requests_expired: number;
  ads_expired: number;
  ads_reminded: number;
  /** F11: visits reminded, and old visit times deleted. */
  viewings_reminded: number;
  notifications_deleted: number;
  emails_deleted: number;
  viewing_slots_deleted: number;
  /** H4: tenants reminded that a month is due (0 while the switch is off). Missing before the H4 migration. */
  rent_due_reminded?: number;
  email_delivery_requested: boolean;
};

/** F11: one visit time of an ad (public.viewing_slots). */
export type ViewingSlotRow = {
  id: string;
  listing_id: string;
  starts_at: string;
  ends_at: string;
  created_by: string | null;
  booked_request_id: string | null;
  booked_at: string | null;
  reminded_at: string | null;
  created_at: string;
};

/** F11: a visit time as request_viewings() returns it. */
export type ViewingTime = { id: string; starts_at: string; ends_at: string };

/** F11: why a member cannot book right now. */
export type ViewingBlock = "pending" | "closed" | "not_live" | "banned";

/** F11: what public.request_viewings() returns for the request's page. */
export type RequestViewings = {
  booking: ViewingTime | null;
  last_visit: Omit<ViewingTime, "id"> | null;
  free: ViewingTime[];
  free_count: number;
  can_book: boolean;
  block: ViewingBlock | null;
  address: { road_address: string; house_no: string | null; exact_lat: number; exact_lng: number } | null;
};

/** F11: one row of public.listing_viewing_slots(), for the landlord side. */
export type ListingViewingSlotRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  booked_request_id: string | null;
  booked_at: string | null;
  member_id: string | null;
  member_name: string | null;
  member_avatar: string | null;
  request_status: RequestStatus | null;
};

/** F11: one row of public.my_upcoming_viewings(). */
export type UpcomingViewingRow = {
  slot_id: string;
  request_id: string;
  listing_id: string;
  listing_title: string | null;
  listing_type: ListingType;
  starts_at: string;
  ends_at: string;
  side: ThreadSide;
  member_name: string | null;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        ProfileRow,
        never,
        {
          full_name?: string;
          avatar_url?: string | null;
          preferred_locale?: AppLocale;
          default_mode?: AppMode | null;
        }
      >;
      profile_private: Table<
        { user_id: string; phone: string | null; phone_verified: boolean; updated_at: string },
        never,
        { phone?: string | null }
      >;
      divisions: Table<LocationRow>;
      districts: Table<LocationRow & { division_id: number }>;
      thanas: Table<LocationRow & { district_id: number }>;
      areas: Table<LocationRow & { thana_id: number; center_lat: number; center_lng: number }>;
      buildings: Table<BuildingRow>;
      building_private: Table<BuildingPrivateRow>;
      building_managers: Table<{
        building_id: string;
        user_id: string;
        role: ManagerRole;
        added_by: string | null;
        created_at: string;
      }>;
      nearby_places: Table<{
        id: string;
        building_id: string;
        kind: NearbyKind;
        name: string;
        walk_minutes: number | null;
      }>;
      units: Table<
        UnitRow,
        UnitEditable & { building_id: string; label: string; unit_kind: UnitKind },
        UnitEditable
      >;
      listings: Table<ListingRow, never, ListingEditable>;
      listing_private: Table<
        { listing_id: string; contact_phone: string | null; whatsapp: string | null },
        never,
        { contact_phone?: string | null; whatsapp?: string | null }
      >;
      listing_photos: Table<ListingPhotoRow>;
      contact_reveals: Table<{ id: string; user_id: string; listing_id: string; created_at: string }>;
      listing_flags: Table<ListingFlagRow>;
      reports: Table<ReportRow>;
      moderation_actions: Table<ModerationActionRow>;
      moderation_words: Table<{ word: string; created_at: string }>;
      rental_requests: Table<RentalRequestRow>;
      messages: Table<MessageRow>;
      tenancies: Table<TenancyRow>;
      tenant_verifications: Table<TenantVerificationRow>;
      notifications: Table<NotificationRow>;
      notification_settings: Table<{ user_id: string; email_enabled: boolean; updated_at: string }>;
      saved_listings: Table<{ user_id: string; listing_id: string; created_at: string }>;
      building_invites: Table<{
        id: string;
        building_id: string;
        email: string;
        invited_by: string;
        status: "pending" | "accepted" | "declined" | "cancelled";
        invitee_id: string | null;
        created_at: string;
        responded_at: string | null;
      }>;
      viewing_slots: Table<ViewingSlotRow>;
      /** H2 receipts and H4 bills: read only (written by the functions below). */
      rent_payments: Table<RentPaymentTableRow>;
      rent_charges: Table<RentChargeRow>;
      rent_changes: Table<RentChangeRow>;
      rent_due_days: Table<RentDueDayRow>;
    };
    Views: { [_ in never]: never };
    Functions: {
      save_building: { Args: { p_building_id: string | null; p_data: Json }; Returns: string };
      create_listing_draft: { Args: { p_unit_id: string }; Returns: string };
      /** Returns the new status: "active", or "pending_review" for the review queue (F5). */
      submit_listing: { Args: { p_listing_id: string }; Returns: ListingStatus };
      reopen_listing: { Args: { p_listing_id: string }; Returns: undefined };
      report_listing: {
        Args: { p_listing_id: string; p_reason: ReportReason; p_details?: string | null };
        Returns: undefined;
      };
      moderate_listing: {
        Args: { p_listing_id: string; p_action: ModerationAction; p_note?: string | null };
        Returns: ListingStatus;
      };
      set_user_ban: { Args: { p_user_id: string; p_banned: boolean; p_note?: string | null }; Returns: undefined };
      admin_list_users: {
        Args: { p_q?: string | null; p_filter?: string | null; p_limit?: number; p_offset?: number };
        Returns: AdminUserRow[];
      };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      /** F6: the ad's poster or a manager of its building. */
      can_manage_listing: { Args: { p_listing_id: string }; Returns: boolean };
      send_request: {
        Args: {
          p_listing_id: string;
          p_household_type: HouseholdType;
          p_members_count: number;
          p_occupation: string;
          p_move_in_date: string;
          p_message?: string | null;
        };
        Returns: string;
      };
      shortlist_request: { Args: { p_request_id: string }; Returns: undefined };
      decline_request: {
        Args: { p_request_id: string; p_reason: DeclineReason; p_note?: string | null };
        Returns: undefined;
      };
      withdraw_request: { Args: { p_request_id: string }; Returns: undefined };
      my_requests: { Args: Record<string, never>; Returns: MyRequestRow[] };
      request_inbox: { Args: Record<string, never>; Returns: InboxRow[] };
      /** F7 message threads. */
      send_message: { Args: { p_request_id: string; p_body: string }; Returns: MessageRow };
      mark_thread_read: { Args: { p_request_id: string }; Returns: number };
      thread_info: { Args: { p_request_id: string }; Returns: ThreadInfoRow[] };
      unread_message_count: { Args: Record<string, never>; Returns: number };
      listing_thread_counts: { Args: { p_listing_id: string }; Returns: ThreadCountRow[] };
      message_threads: { Args: Record<string, never>; Returns: MessageThreadRow[] };
      /** F8 offer and confirm. make_offer returns when the offer expires; accept_offer the tenancy id. */
      make_offer: {
        Args: {
          p_request_id: string;
          p_monthly_rent: number;
          p_advance: number;
          p_start_date: string;
          p_note?: string | null;
        };
        Returns: string;
      };
      accept_offer: {
        Args: {
          p_request_id: string;
          p_nid_encrypted: string;
          p_nid_last4: string;
          p_photo_path: string;
          p_permanent_address: string;
          p_consent: boolean;
        };
        Returns: string;
      };
      /** F9 notifications. */
      unread_notification_count: { Args: Record<string, never>; Returns: number };
      mark_notifications_read: {
        Args: { p_notification_id?: string | null; p_request_id?: string | null };
        Returns: number;
      };
      set_email_notifications: { Args: { p_enabled: boolean }; Returns: undefined };
      claim_notification_emails: { Args: { p_secret: string; p_limit?: number }; Returns: NotificationEmailRow[] };
      finish_notification_emails: {
        Args: { p_secret: string; p_sent: string[]; p_failed: string[]; p_error?: string | null };
        Returns: undefined;
      };
      /** F10 managing ads and properties. */
      pause_listing: { Args: { p_listing_id: string }; Returns: undefined };
      resume_listing: { Args: { p_listing_id: string }; Returns: undefined };
      /** Returns the new expiry time. */
      renew_listing: { Args: { p_listing_id: string }; Returns: string };
      mark_listing_rented: { Args: { p_listing_id: string }; Returns: undefined };
      mark_unit_vacant: { Args: { p_unit_id: string }; Returns: undefined };
      /** Returns the new draft's id. */
      relist_listing: { Args: { p_listing_id: string }; Returns: string };
      /** Returns "active", or "pending_review" when a change needs an admin's check. */
      edit_live_listing: {
        Args: { p_listing_id: string; p_values: Json; p_contact?: Json | null };
        Returns: ListingStatus;
      };
      invite_caretaker: { Args: { p_building_id: string; p_email: string }; Returns: string };
      cancel_building_invite: { Args: { p_invite_id: string }; Returns: undefined };
      /** Returns the building's id. */
      respond_building_invite: { Args: { p_invite_id: string; p_accept: boolean }; Returns: string };
      remove_building_manager: { Args: { p_building_id: string; p_user_id: string }; Returns: undefined };
      building_team: { Args: { p_building_id: string }; Returns: BuildingTeamRow[] };
      my_building_invites: { Args: Record<string, never>; Returns: MyBuildingInviteRow[] };
      is_building_owner: { Args: { p_building_id: string }; Returns: boolean };
      listing_has_requests: { Args: { p_listing_id: string }; Returns: boolean };
      set_listing_saved: { Args: { p_listing_id: string; p_saved: boolean }; Returns: boolean };
      my_saved_listings: { Args: Record<string, never>; Returns: SavedListingRow[] };
      admin_run_scheduled_jobs: { Args: Record<string, never>; Returns: ScheduledJobsResult };
      /** F11 viewing slots. add_viewing_slots returns how many times were added; book_viewing the start. */
      add_viewing_slots: {
        Args: { p_listing_id: string; p_date: string; p_from: string; p_to: string; p_minutes: number };
        Returns: number;
      };
      remove_viewing_slot: { Args: { p_slot_id: string }; Returns: undefined };
      book_viewing: { Args: { p_request_id: string; p_slot_id: string }; Returns: string };
      cancel_viewing: { Args: { p_request_id: string }; Returns: undefined };
      request_viewings: { Args: { p_request_id: string }; Returns: RequestViewings | null };
      listing_viewing_slots: { Args: { p_listing_id: string }; Returns: ListingViewingSlotRow[] };
      my_upcoming_viewings: { Args: { p_limit?: number }; Returns: UpcomingViewingRow[] };
      /** H1 tenancy pages. */
      end_tenancy: {
        Args: { p_tenancy_id: string; p_ended_on: string; p_reason: TenancyEndReason; p_note?: string | null };
        Returns: undefined;
      };
      managed_tenancies: { Args: Record<string, never>; Returns: ManagedTenancyRow[] };
      my_tenancies: { Args: Record<string, never>; Returns: MyTenancyRow[] };
      tenancy_info: { Args: { p_tenancy_id: string }; Returns: TenancyInfoRow[] };
      /** H2 rent ledger and receipts. record_rent_payment returns the new receipt's id. */
      record_rent_payment: {
        Args: {
          p_tenancy_id: string;
          p_kind: PaymentKind;
          p_for_month: string | null;
          p_amount: number;
          p_paid_on: string;
          p_method: PaymentMethod;
          p_reference?: string | null;
        };
        Returns: string;
      };
      void_rent_receipt: { Args: { p_receipt_id: string; p_reason: string }; Returns: undefined };
      tenancy_rent_payments: { Args: { p_tenancy_id: string }; Returns: RentPaymentRow[] };
      rent_receipt_info: { Args: { p_receipt_id: string }; Returns: RentReceiptInfoRow[] };
      /** H5 DMP form and agreement. */
      save_dmp_form: { Args: { p_tenancy_id: string; p_form: Json }; Returns: undefined };
      save_tenancy_agreement: { Args: { p_tenancy_id: string; p_terms: Json }; Returns: undefined };
      save_landlord_details: {
        Args: { p_father_name: string; p_address: string; p_nid_encrypted: string | null; p_nid_last4: string | null };
        Returns: undefined;
      };
      /** H6 notice board and emergency alerts. post_* return the notice's id. */
      post_building_notice: {
        Args: {
          p_building_id: string;
          p_kind: Exclude<NoticeKind, "rent_change">;
          p_title: string | null;
          p_body: string | null;
          p_starts_at: string | null;
          p_ends_at: string | null;
          p_unit_ids: string[] | null;
        };
        Returns: string;
      };
      post_rent_notice: {
        Args: { p_tenancy_id: string; p_from_month: string; p_monthly_rent: number; p_note: string | null };
        Returns: string;
      };
      remove_building_notice: { Args: { p_notice_id: string }; Returns: undefined };
      my_board_buildings: { Args: Record<string, never>; Returns: BoardBuildingRow[] };
      my_board_counts: { Args: Record<string, never>; Returns: { unread_notices: number; open_alerts: number }[] };
      building_notice_list: { Args: { p_building_id: string }; Returns: NoticeListRow[] };
      notice_info: { Args: { p_notice_id: string }; Returns: NoticeInfoRow[] };
      notice_readers: { Args: { p_notice_id: string }; Returns: NoticeReaderRow[] };
      notice_form_tenancies: { Args: { p_building_id: string }; Returns: NoticeFormTenancyRow[] };
      mark_notice_read: { Args: { p_notice_id: string }; Returns: number };
      raise_building_alert: {
        Args: { p_building_id: string; p_kind: AlertKind; p_place: string | null; p_note: string | null };
        Returns: { alert_id: string; created: boolean }[];
      };
      close_building_alert: {
        Args: { p_alert_id: string; p_close_kind: AlertCloseKind; p_note: string | null };
        Returns: undefined;
      };
      set_alert_safe: { Args: { p_alert_id: string; p_safe: boolean }; Returns: undefined };
      alert_info: { Args: { p_alert_id: string }; Returns: AlertInfoRow[] };
      alert_members: { Args: { p_alert_id: string }; Returns: AlertMemberRow[] };
      building_alert_list: { Args: { p_building_id: string }; Returns: AlertListRow[] };
      my_open_alerts: { Args: Record<string, never>; Returns: OpenAlertRow[] };
      mark_alert_notifications_read: { Args: { p_alert_id: string }; Returns: number };
      tenancy_papers: { Args: { p_tenancy_id: string }; Returns: TenancyPapersRow[] };
      mark_papers_notifications_read: { Args: { p_tenancy_id: string }; Returns: number };
      /** H4 bills and dues. add_rent_charges returns how many lines were added. */
      add_rent_charges: {
        Args: { p_tenancy_id: string; p_for_month: string; p_lines: Json };
        Returns: number;
      };
      remove_rent_charge: { Args: { p_charge_id: string }; Returns: undefined };
      set_rent_change: {
        Args: { p_tenancy_id: string; p_from_month: string; p_monthly_rent: number };
        Returns: undefined;
      };
      set_rent_due_day: {
        Args: { p_tenancy_id: string; p_due_day: number | null; p_next_month: boolean | null };
        Returns: undefined;
      };
      managed_rent_buildings: { Args: Record<string, never>; Returns: ManagedRentBuildingRow[] };
      /** H3 maintenance requests. raise_maintenance_request returns the request's id (p_id). */
      raise_maintenance_request: {
        Args: {
          p_id: string;
          p_tenancy_id: string;
          p_category: MaintenanceCategory;
          p_priority: MaintenancePriority;
          p_description: string;
          p_photo_paths?: string[];
        };
        Returns: string;
      };
      update_maintenance_request: {
        Args: { p_id: string; p_status: MaintenanceAnswer; p_note?: string | null };
        Returns: undefined;
      };
      withdraw_maintenance_request: { Args: { p_id: string }; Returns: undefined };
      tenancy_maintenance_requests: { Args: { p_tenancy_id: string }; Returns: MaintenanceRow[] };
      managed_maintenance_requests: { Args: Record<string, never>; Returns: ManagedMaintenanceRow[] };
      managed_maintenance_counts: { Args: Record<string, never>; Returns: MaintenanceCounts[] };
      maintenance_info: { Args: { p_id: string }; Returns: MaintenanceInfoRow[] };
      maintenance_request_updates: { Args: { p_id: string }; Returns: MaintenanceUpdateRow[] };
      mark_maintenance_notifications_read: { Args: { p_id: string }; Returns: number };
      can_manage_building: { Args: { p_building_id: string }; Returns: boolean };
      add_listing_photo: {
        Args: { p_listing_id: string; p_path: string; p_width: number; p_height: number; p_hash: string | null };
        Returns: string;
      };
      remove_listing_photo: { Args: { p_photo_id: string }; Returns: string };
      reorder_listing_photos: { Args: { p_listing_id: string; p_photo_ids: string[] }; Returns: undefined };
      reveal_contact: {
        Args: { p_listing_id: string };
        Returns: { contact_phone: string | null; whatsapp: string | null; remaining: number }[];
      };
      search_listings: {
        Args: {
          p_q?: string | null;
          p_area_ids?: number[] | null;
          p_types?: string[] | null;
          p_tenant_types?: string[] | null;
          p_rent_min?: number | null;
          p_rent_max?: number | null;
          p_bedrooms_min?: number | null;
          p_amenities?: string[] | null;
          p_gas?: string | null;
          p_available_by?: string | null;
          p_bounds?: number[] | null;
          p_sort?: string;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: SearchListingRow[];
      };
    };
    Enums: {
      app_locale: AppLocale;
      app_mode: AppMode;
      report_reason: ReportReason;
      report_status: ReportStatus;
      moderation_action: ModerationAction;
      request_status: RequestStatus;
      household_type: HouseholdType;
      decline_reason: DeclineReason;
      tenancy_status: TenancyStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Profile = ProfileRow;
export type ProfilePrivate = Database["public"]["Tables"]["profile_private"]["Row"];
export type Area = Database["public"]["Tables"]["areas"]["Row"];
