update public.orders
set status = 'arrived_destination'
where status = 'arrived';

update public.order_status_history
set status = 'arrived_destination'
where status = 'arrived';

create or replace view public.partner_recent_orders as
select
  o.partner_id,
  o.customer_name as patient_name,
  (
    to_char(o.created_at at time zone 'Asia/Jakarta', 'DD Mon YYYY HH24:MI') ||
    ' · ' ||
    case
      when o.service_type = 'darurat' then 'Darurat'
      when o.service_type = 'terjadwal' then 'Terjadwal'
      else 'Jenazah'
    end
  )::text as meta,
  case
    when o.status = 'completed' then 'Selesai'
    when o.status = 'cancelled' then 'Dibatalkan'
    when o.status = 'arrived_destination' then 'Sampai tujuan'
    when o.status = 'picked_up' then 'Pasien dijemput'
    when o.status = 'en_route' then 'Berangkat'
    when o.status = 'assigned' then 'Unit ditugaskan'
    when o.status = 'confirmed' then 'Terkonfirmasi'
    else 'Menunggu konfirmasi'
  end as status_label
from public.orders o
where o.partner_id is not null
order by o.created_at desc;
