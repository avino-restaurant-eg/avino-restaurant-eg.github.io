-- أكواد البداية اللي الموقع بيعرضها في قسم العروض وشريط الإعلان.
-- آمن لإعادة التشغيل: مش بيعدّل كود موجود ولا بيصفّر عدّاد الاستخدام.
-- بعد الإنشاء تقدر تعدّل الأكواد أو تضيف غيرها من لوحة التحكم ← تبويب العروض.

insert into public.coupons (code, kind, value, min_order, max_uses, expires_at, note, active)
values
  ('AVINO10',   'percent',  10, 150, null, null, 'خصم 10% على أي أوردر فوق 150 جنيه', true),
  ('WELCOME25', 'fixed',    25, 100, null, null, 'خصم 25 جنيه لأول أوردر', true),
  ('FREEDEL',   'delivery',  0, 200, null, null, 'توصيل مجاني للأوردرات فوق 200 جنيه', true)
on conflict (code) do nothing;
