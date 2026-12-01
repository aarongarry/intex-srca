/*
  One consent summary for a field entry, shared by the dashboard's review queue and the
  Field Review screen so the two can never disagree about whether an entry is safe.

    missing  = a photo shows people but has no consent, or a success story has none
    guardian = consent recorded and at least one person is a child
    recorded = consent recorded for adults
    none     = nobody shown or quoted

  Returns a SQL expression; `alias` is the field_entries alias in the calling query.
  (Alias values come from our own code, never from a request.)
*/
function consentStateSql(alias = "fe") {
  const id = `${alias}.entry_id`;
  return `case
      when exists (select 1 from media m where m.entry_id = ${id} and m.shows_people
                   and not exists (select 1 from media_consent mc where mc.media_id = m.media_id))
        or (${alias}.entry_type = 'Success story'
            and not exists (select 1 from entry_consent ec where ec.entry_id = ${id}))
        then 'missing'
      when exists (select 1 from entry_consent ec join consents k on k.consent_id = ec.consent_id
                   where ec.entry_id = ${id} and k.is_minor)
        or exists (select 1 from media m join media_consent mc on mc.media_id = m.media_id
                   join consents k on k.consent_id = mc.consent_id
                   where m.entry_id = ${id} and k.is_minor)
        then 'guardian'
      when exists (select 1 from entry_consent ec where ec.entry_id = ${id})
        or exists (select 1 from media m join media_consent mc on mc.media_id = m.media_id
                   where m.entry_id = ${id})
        then 'recorded'
      else 'none' end`;
}

module.exports = { consentStateSql };
