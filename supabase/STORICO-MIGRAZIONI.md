# Storico delle migrazioni

⚠️ **Lo schema del database non è versionato in questo repository.** In
`supabase/` c'è solo `functions/`. Tabelle, policy, trigger e funzioni vivono
soltanto dentro Supabase (progetto `cjvtynutpsatwauocrdf`).

Questo file è l'**indice** di ciò che esiste lassù, aggiornato al 25 agosto 2026:
106 migrazioni, 247.636 caratteri di SQL. Serve a sapere cosa cercare e in che
ordine, non a ricostruire niente.

## Per scaricare il contenuto vero

```bash
npx supabase login
npx supabase link --project-ref cjvtynutpsatwauocrdf
npx supabase db pull
```

Chiede la password del database (Supabase → Project Settings → Database; se
non la ricordi si può rigenerare da lì). Scrive un file in
`supabase/migrations/`. Da quel momento in poi lo schema sta anche nel
repository e ci resta.

## L'elenco

| # | Data | Nome | Caratteri |
|---|---|---|---|
| 1 | 2026-01-20 | init_pricing_schema | 1.103 |
| 2 | 2026-01-20 | populate_pricing_data | 1.664 |
| 3 | 2026-06-13 | b2b_ecommerce_schema | 7.030 |
| 4 | 2026-06-13 | b2b_schema_hardening | 706 |
| 5 | 2026-06-13 | oil_variants_and_chimica | 1.732 |
| 6 | 2026-06-13 | product_description_and_docs | 398 |
| 7 | 2026-06-15 | product_lines_showcase_fields | 140 |
| 8 | 2026-06-15 | products_immagini_gallery | 62 |
| 9 | 2026-06-15 | product_lines_diagram | 108 |
| 10 | 2026-06-15 | messaggi_contatto | 481 |
| 11 | 2026-06-17 | auto_create_officina_on_signup | 907 |
| 12 | 2026-06-17 | add_codice_cliente_to_officine | 428 |
| 13 | 2026-06-17 | admin_role_and_policies | 1.653 |
| 14 | 2026-06-17 | l2f_academy_corsi | 2.184 |
| 15 | 2026-06-17 | corsi_extended_fields_storage | 1.593 |
| 16 | 2026-06-17 | cron_infra_app_config | 483 |
| 17 | 2026-06-17 | schedule_course_reminders_cron | 733 |
| 18 | 2026-06-17 | officine_obiettivo_cashback | 263 |
| 19 | 2026-06-17 | corsi_crediti_prezzo_partecipanti | 1.617 |
| 20 | 2026-06-17 | enforce_crediti_corsi | 768 |
| 21 | 2026-06-17 | audit_officine_log | 2.606 |
| 22 | 2026-06-18 | officine_addon_flex_marketing_bancadati | 2.511 |
| 23 | 2026-07-04 | officine_dual_site_flags | 673 |
| 24 | 2026-07-04 | handle_new_officina_origine | 742 |
| 25 | 2026-07-04 | officine_guard_admin_bypass | 1.052 |
| 26 | 2026-07-04 | log_officina_update_flags | 2.629 |
| 27 | 2026-07-04 | officine_autoflag_on_activation | 844 |
| 28 | 2026-07-04 | l2f_flag_enforcement_rls | 1.604 |
| 29 | 2026-07-06 | cra_store_catalog | 1.909 |
| 30 | 2026-07-06 | cra_order_items_ref_and_numbering | 1.004 |
| 31 | 2026-07-06 | cra_storage_bucket_and_config | 840 |
| 32 | 2026-07-06 | cra_catalog_restricted_to_enabled | 820 |
| 33 | 2026-07-06 | is_cra_abilitata_helper | 746 |
| 34 | 2026-07-06 | officine_guard_protect_privileged_fields | 1.760 |
| 35 | 2026-07-06 | cra_categories_hierarchy_and_tags | 14.435 |
| 36 | 2026-07-06 | import_l2f_batterie_lampade_lubrificanti | 3.776 |
| 37 | 2026-07-06 | cra_products_attributi_backfill | 1.715 |
| 38 | 2026-07-11 | distinte_reference | 570 |
| 39 | 2026-07-11 | netto_per_distinta | 786 |
| 40 | 2026-07-11 | cra_product_netto | 915 |
| 41 | 2026-07-11 | listino_tag | 741 |
| 42 | 2026-07-11 | officine_distinte | 812 |
| 43 | 2026-07-23 | categorie_cliente | 1.056 |
| 44 | 2026-07-23 | listini_e_prezzi | 2.755 |
| 45 | 2026-07-23 | funzioni_risoluzione_prezzo | 3.009 |
| 46 | 2026-07-23 | rinomina_fonte_listino | 303 |
| 47 | 2026-07-25 | netto_chiave_singola | 739 |
| 48 | 2026-07-25 | app_config_lettura_admin | 421 |
| 49 | 2026-07-28 | catalogo_unico_colonne | 1.375 |
| 50 | 2026-07-28 | catalogo_unico_migrazione_dati | 899 |
| 51 | 2026-07-28 | reparti_prodotti_nuovi_su_cra | 663 |
| 52 | 2026-07-28 | rls_catalogo_per_vetrina | 1.082 |
| 53 | 2026-07-28 | cra_netto_utente | 1.874 |
| 54 | 2026-07-28 | ritiro_tabelle_cra_duplicate | 632 |
| 55 | 2026-08-01 | products_scrittura_admin | 472 |
| 56 | 2026-08-01 | netti_scrittura_admin | 1.251 |
| 57 | 2026-08-01 | cra_vetrina_taglia_offerte | 2.284 |
| 58 | 2026-08-01 | prezzi_dedicati_singolo_cliente | 955 |
| 59 | 2026-08-01 | netto_utente_prezzo_personale | 4.148 |
| 60 | 2026-08-04 | staff_zone_e_dipendenti | 1.954 |
| 61 | 2026-08-04 | staff_funzioni_e_rls | 2.552 |
| 62 | 2026-08-04 | officine_anagrafiche_senza_accesso | 2.030 |
| 63 | 2026-08-04 | officine_codice_cliente_unique_semplice | 432 |
| 64 | 2026-08-04 | aggancio_registrazione_anagrafica | 3.160 |
| 65 | 2026-08-04 | conta_officine_per_categoria | 1.129 |
| 66 | 2026-08-04 | officine_origine_manuale | 405 |
| 67 | 2026-08-04 | officine_province | 499 |
| 68 | 2026-08-04 | interno_annunci | 4.881 |
| 69 | 2026-08-04 | interno_card_center | 8.853 |
| 70 | 2026-08-04 | interno_moduli_permessi_dashboard | 7.020 |
| 71 | 2026-08-05 | interno_notifiche_e_foto | 5.986 |
| 72 | 2026-08-05 | avvisi_aspetto_e_countdown | 4.773 |
| 73 | 2026-08-05 | avvisi_colore_effetto | 3.860 |
| 74 | 2026-08-05 | dashboard_riquadri_nascondibili | 2.011 |
| 75 | 2026-08-05 | riquadri_taglie_ammesse | 2.932 |
| 76 | 2026-08-05 | clienti_del_rappresentante | 5.372 |
| 77 | 2026-08-05 | esito_accettata | 905 |
| 78 | 2026-08-05 | storico_proposte_e_prezzi_scheda | 4.153 |
| 79 | 2026-08-05 | statistiche_proposte | 5.514 |
| 80 | 2026-08-05 | officine_libere_per_agente | 1.542 |
| 81 | 2026-08-05 | prendi_lascia_cliente | 2.164 |
| 82 | 2026-08-05 | statistiche_complete | 11.578 |
| 83 | 2026-08-05 | modulo_profilo_e_traguardi | 3.983 |
| 84 | 2026-08-05 | avatar_caricabile_dal_personale | 774 |
| 85 | 2026-08-05 | tracce_uso_e_traguardi_per_ruolo | 6.134 |
| 86 | 2026-08-05 | taglia_4x1 | 455 |
| 87 | 2026-08-06 | tipi_scheda_conformi_a_projectb | 2.527 |
| 88 | 2026-08-06 | schede_utente_con_icona | 1.799 |
| 89 | 2026-08-06 | schede_utente_con_filiali | 2.379 |
| 90 | 2026-08-06 | tipi_scheda_colori_leggibili | 1.362 |
| 91 | 2026-08-06 | prezzo_ordine_deciso_dal_database | 5.083 |
| 92 | 2026-08-06 | totale_ordine_per_riga | 346 |
| 93 | 2026-08-06 | configurazione_per_riquadro | 2.647 |
| 94 | 2026-08-06 | traccia_attivita | 3.145 |
| 95 | 2026-08-06 | statistiche_attivita_admin | 8.372 |
| 96 | 2026-08-06 | traguardi_datati | 7.543 |
| 97 | 2026-08-06 | miei_traguardi_qualificata | 4.245 |
| 98 | 2026-08-06 | miei_traguardi_su_jsonb | 2.809 |
| 99 | 2026-08-07 | etichette_prodotto_nel_deposito | 2.727 |
| 100 | 2026-08-07 | documenti_prodotto_nel_deposito | 2.234 |
| 101 | 2026-08-07 | rinomina_media_nomi_non_ammessi | 3.082 |
| 102 | 2026-08-25 | notifiche_push_iscrizioni | 3.630 |
| 103 | 2026-08-25 | search_path_fisso_funzioni_ausiliarie | 467 |
| 104 | 2026-08-25 | prezzo_riga_l2f_a_contenitore | 3.765 |
| 105 | 2026-08-25 | prezzo_riga_imposto_anche_su_l2f | 1.269 |
| 106 | 2026-08-25 | totale_ordine_anche_su_l2f | 1.693 |
| 107 | 2026-08-25 | esito_inviata_e_tipi_documento | 2.455 |
| 108 | 2026-08-25 | esito_torna_a_due_stati | 957 |
| 109 | 2026-08-25 | documento_predefinito_per_cliente | 670 |
| 110 | 2026-08-25 | clienti_agente_col_documento | 2.076 |
| 111 | 2026-08-25 | documento_predefinito_come_tipo_vero | 1.053 |
| 112 | 2026-08-26 | elenco_media_non_usati | 2.331 |
| 113 | 2026-08-26 | non_usati_esclude_i_caricati_da_poco | 2.994 |
| 114 | 2026-08-26 | avvio_area_interna | 4.838 |
| 115 | 2026-08-26 | rls_zona_su_schede_e_annunci | 1.430 |
| 116 | 2026-08-26 | notifiche_con_rotta_giusta_e_traguardo_privato | 4.180 |
| 117 | 2026-08-26 | prezzi_interni_e_anagrafica_blindata | 8.900 |
| 118 | 2026-08-26 | officine_guard_niente_null | 2.100 |
| 119 | 2026-08-26 | ordini_numero_e_stato_dal_database | 2.600 |
| 120 | 2026-08-26 | inviti_cliente_al_posto_della_piva | 7.300 |
| 121 | 2026-08-26 | aggancia_registrazione_all_anagrafica | 4.500 |
| 122 | 2026-08-26 | aggancio_libera_prima_l_accesso | 3.900 |
| 123 | 2026-08-26 | aggancio_colonne_giuste | 3.700 |
| 124 | 2026-08-26 | corsi_notifiche_e_offerte_a_posto | 4.900 |
| 125 | 2026-08-27 | cra_prezzo_riga_a_contenitore | 3.400 |
| 126 | 2026-08-27 | inviti_anche_per_il_personale | 6.900 |
| 127 | 2026-08-27 | invito_personale_solo_a_email_confermata | 3.500 |
| 128 | 2026-08-27 | inviti_traccia_l_invio | 260 |
| 129 | 2026-08-27 | desk_e_clienti_solo_a_chi_vende | 1.400 |
| 130 | 2026-08-27 | giro_di_presentazione_visto | 1.500 |
| 131 | 2026-08-27 | il_personale_atterra_nell_area_interna | 1.100 |
| 132 | 2026-08-27 | cancellare_un_accesso_non_cancella_la_persona | 1.600 |
| 133 | 2026-08-29 | ruolo_finanza | 440 |
| 134 | 2026-08-29 | chi_comanda_non_e_piu_una_stringa_sparsa | 10.150 |
| 135 | 2026-08-29 | gli_inviti_ai_clienti_scrivevano_su_una_tabella_inesistente | 6.070 |
| 136 | 2026-08-29 | i_clienti_li_gestisce_anche_il_manager | 6.697 |
| 137 | 2026-08-29 | il_centralino_cura_le_schede_education | 2.924 |
| 138 | 2026-08-29 | education_le_filiali_senza_girare_in_tondo | 1.326 |
| 139 | 2026-08-29 | la_ricerca_diceva_nessun_cliente_trovato_di_uno_che_ce | 3.135 |
| 140 | 2026-08-29 | finanza_al_suo_posto_e_la_cassetta_dei_suggerimenti | 5.106 |
| 141 | 2026-08-29 | un_cliente_puo_avere_piu_agenti | 2.900 |
| 142 | 2026-08-29 | tutto_passa_alla_tabella_degli_affidi | 14.500 |
| 143 | 2026-08-29 | il_centralino_vede_le_card_di_tutte_le_filiali | 3.300 |
| 144 | 2026-08-29 | l2f_i_pacchetti_hanno_un_livello | 2.700 |
| 145 | 2026-08-29 | l2f_i_prezzi_veri_dei_pacchetti | 1.100 |
| 146 | 2026-09-05 | affidare_un_cliente_a_qualcun_altro | 4.895 |
| 147 | 2026-09-05 | chi_risponde_a_chi_e_i_numeri_della_squadra | 6.655 |
| 148 | 2026-09-05 | il_cra_store_anche_al_personale | 3.684 |
| — | 2026-11-28 | annuncio_in_un_passo (eseguita dal SQL Editor: non compare nell'elenco delle migrazioni di Supabase) | 3.285 |
| — | 2026-12-02 | richieste_clienti (eseguita dal SQL Editor: non compare nell'elenco delle migrazioni di Supabase) | 27.811 |

Dal 5 settembre l'elenco non è più completo: le migrazioni dei lubrificanti e
del foglio dei listini stanno solo in Supabase (Database → Migrations).

## Dove guardare per capire una cosa

| Se ti serve capire | Guarda |
|---|---|
| Come nascono i prezzi | 43-48, 53, 58-59, 125 |
| Chi può vedere cosa (RLS) | 13, 25, 28, 32-34, 52, 115, 117, 124 |
| Il catalogo condiviso fra i due siti | 49-54 |
| Il modulo interno | 60-61, 68-76, 83-86, 93 |
| Statistiche e traguardi | 79, 82, 94-98 |
| Foto e documenti nel deposito | 99-101 |
| Notifiche push | 102 |
| Prezzo degli ordini imposto dal database | 91-92, 104-106 |
| Documenti da emettere al cliente | 107-111 |
| Pulizia dei file non più usati | 112-113 |
| Dove si atterra dopo il login | 114, 131 |
| Il giro di presentazione | 130 |
| Come entra un cliente o un collega (inviti) | 120-123, 126-128, 132 |
| Ordini: numero, stato e totali imposti | 119 |
| Notifiche: a chi arrivano e dove portano | 116, 124 |
| Chi ha il grado di manager | 133-134, 136 — `is_manager()`, una domanda sola |
| Il centralino e le schede Education | 137-138 |
| Chi può creare e gestire i clienti | 136 |
| I suggerimenti dal pulsante sopra la campanella | 140 |
| Chi segue un cliente (più d'uno per volta) | 141-142 — `officina_agenti`, `seguo_cliente()` |
| Gli affidi com'erano prima dell'azzeramento | `affidi_prima_del_reset`, creata in 141 |
| Il centralino e le card delle altre filiali | 143 |
| I pacchetti L2F e i cambi di piano | 144 — `packages.livello`, `richieste_piano` |
| Quanto costano i pacchetti L2F | 145 — e il listino è scritto nel commento |
| Assegnare un cliente a una persona | 146 — `affida_cliente()`, `togli_affido()` |
| L'area manager e i numeri della squadra | 147 — `responsabile_id`, `mia_squadra()` |
| Il CRA Store aperto a un dipendente | 148 — `dipendenti.cra_abilitata`, prezzi base |
| Salvare un annuncio con le sue filiali | annuncio_in_un_passo — `salva_annuncio()`; la notifica `annuncio_notifica` parte a fine transazione |
| Chi assegna i clienti e le richieste dei colleghi | richieste_clienti — assegnare e togliere solo a chi gestisce (`cambia_chi_segue()`, in un colpo solo); gli altri chiedono (`chiedi_cliente()`) e un responsabile risponde (`decidi_richiesta_cliente()`); `officina_agenti_tolti` serve a «Annulla» |
| Le immagini delle promozioni fatte con OpenAI | immagini_promozioni — `promo_ia` (modello, qualità, tetto del mese), `promo_immagini` (ogni disegno, con quanto è costato), `promo_immagine_prenota()` solo per la funzione `crea-immagine-promo`; `moduli_interni.funzione_di` segna una funzione accesa per ruolo o persona dentro un altro modulo, `modulo_abilitato()` la controlla |
