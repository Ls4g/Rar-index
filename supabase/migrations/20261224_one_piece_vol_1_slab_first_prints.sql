-- Record of a live data change, applied 24 Dec 2026 with Shamar's yes. 3 graded copies of the Japanese One Piece
-- vol 1 were filed as later printings although the Beckett label in each
-- listing's own photo reads "Shueisha, 12/1997 - 1st Printing". They become
-- proven first prints, with that photo as the proof (as the other slabs have).
-- The 7.0 copy's label also says "ALTERED ... Edges of book sanded", so its
-- grade is recorded as "7.0 Altered" and never pools with a clean 7.0.
do $$
declare moved integer := 0; r record; hit uuid;
begin
  for r in select * from (values
    ('298488781634', 'https://i.ebayimg.com/images/g/MHcAAeSwkB5p8vlX/s-l1600.webp'),
    ('137649212524', 'https://i.ebayimg.com/images/g/j1oAAeSwIR1qiWsc/s-l1600.webp'),
    ('158077598082', 'https://i.ebayimg.com/images/g/WQ8AAeSwW0ZqVAxP/s-l1600.webp')) as v(item, proof)
  loop
    select id into strict hit from public.price_observations
      where edition_id in ('9e28c5a9-fe72-47a6-a6fb-b99304885ee3', 'f85e616c-7aa8-4806-8c18-2af0d5aa78be') and match_status = 'verified_match'
        and print_classification = 'printing_not_identified' and source_listing_url like '%/itm/' || r.item || '%';
    update public.price_observations
      set print_classification = 'first_print_proven', printing_proof_url = r.proof, known_printing_number = null, updated_at = now(),
          grade_label = case when r.item = '158077598082' then '7.0 Altered' else grade_label end
      where id = hit;
    insert into public.price_print_classification_decisions (observation_id, classification, printing_proof_url, known_printing_number, decision_notes, reviewed_by)
      values (hit, 'first_print_proven', r.proof, null, 'Beckett label in the listing photo reads "Shueisha, 12/1997 - 1st Printing". Refiled at Shamar''s request, 24 Dec 2026.', 'SP');
    moved := moved + 1;
  end loop;
  if moved <> 3 then raise exception 'Expected 3 sales, found %; nothing changed.', moved; end if;
end $$;
