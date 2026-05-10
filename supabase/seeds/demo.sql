insert into public.partners (
  id, name, legal_name, slug, city, operational_radius_km, is_active, verification_status
) values
  ('partner-yssm', 'Yayasan Sehat Mandiri', 'Yayasan Sehat Mandiri', 'yayasan-sehat-mandiri', 'Depok', 15, true, 'approved'),
  ('partner-pmi-depok', 'PMI Kota Depok', 'Palang Merah Indonesia Kota Depok', 'pmi-kota-depok', 'Depok', 18, true, 'approved')
on conflict (id) do nothing;

insert into public.ambulance_units (
  id, partner_id, unit_code, service_type, support_level, card_color, badge_label, base_area, is_active, is_available
) values
  ('unit-yssm-01', 'partner-yssm', 'AMB-01', 'darurat', 'Basic life support', 'mint', 'Terdekat', 'Depok', true, true),
  ('unit-pmi-icu-02', 'partner-pmi-depok', 'ICU-02', 'darurat', 'Advanced support', 'sand', 'ICU Mobile', 'Depok', true, true)
on conflict (id) do nothing;

insert into public.partner_price_rules (
  partner_id, service_type, min_amount, max_amount
) values
  ('partner-yssm', 'darurat', 250000, 400000),
  ('partner-pmi-depok', 'darurat', 400000, 700000)
on conflict (partner_id, service_type) do nothing;

insert into public.orders (
  order_number, partner_id, selected_unit_id, service_type, status, customer_name, customer_phone,
  pickup_address, destination_address, estimated_price_min, estimated_price_max, final_price
) values
  ('AMB-DEMO-001', 'partner-yssm', 'unit-yssm-01', 'terjadwal', 'completed', 'Budi Santoso', '081234567890', 'Jl. Margonda Raya', 'RS Mitra Keluarga', 250000, 400000, 320000),
  ('AMB-DEMO-002', 'partner-yssm', 'unit-yssm-01', 'darurat', 'completed', 'Siti Rahayu', '081234567891', 'Beji, Depok', 'RS Universitas Indonesia', 250000, 400000, 350000),
  ('AMB-DEMO-003', 'partner-yssm', 'unit-yssm-01', 'jenazah', 'completed', 'Ahmad Fauzi', '081234567892', 'Sawangan, Depok', 'TPU Tanah Kusir', 300000, 500000, 450000)
on conflict (order_number) do nothing;
