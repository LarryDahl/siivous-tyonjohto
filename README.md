# Siivouksen työnjohto – demo

Demo kotisiivousyrityksen työnjohtajalle. Kaikki data on kuvitteellista.

## Linkit

- **Demo:** [TÄYDENNÄ: Vercel-osoite]. Kirjautumista ei ole, joten käyttäjätunnusta tai salasanaa ei tarvita. Kaikki data on kuvitteellista.
- **Lähdekoodi:** [TÄYDENNÄ: GitHub-repon osoite]

## Mikä ongelma ratkaistaan

Kotisiivouksessa sairastumiset selviävät aamulla, kun asiakkaat odottavat jo siivoojaa. Työnjohtaja joutuu käymään käsin läpi, kuka ehtii, ketä asiakas sietää ja kenellä on avain. Demo ehdottaa jokaiselle käynnille parhaan korvaajan perusteluineen ja luonnostelee asiakasviestin, jolloin uudelleenjako onnistuu alle tunnissa. Jos korvaajaa ei ole, demo ehdottaa kahta vaihtoehtoista aikaa.

[TÄYDENNÄ: oma kuvaus ongelmasta ja kenelle demo on tarkoitettu]

## Kokeile demoa (5 askelta)

Sovellus avautuu tiistaihin 8.12.2026. Jos selaimessa on vanha tila, paina ensin **Palauta demodata**. **Palauta: Aino sairastunut** aloittaa suoraan tilanteesta, jossa Aino on poissa ja hänen neljä käyntiään odottavat käsittelyä (voit hypätä askeleeseen 3).

1. **Aikajana.** Katso päivän aikajanaa: 10 siivoojaa, käynnit palkkeina ja siirtymät ohuina harmaina palkkeina. Klikkaa käyntiä, niin sivupaneeliin aukeavat asiakkaan tiedot, avain ja käyntihistoria.
2. **Aino sairastuu.** Klikkaa Ainon nimeä ja valitse **Merkitse poissaolevaksi tälle päivälle**. Vahvista modaalissa. Ainon neljä käyntiä siirtyvät riville *Ilman tekijää*, ja ylös tulee hälytyspalkki.
3. **Käsittele.** Paina hälytyspalkin **Käsittele**-painiketta. Jokaiselle käynnille näytetään kolme parasta korvaajaa pisteineen ja perusteluineen. Avaa myös *Miksi muut eivät käy?*.
4. **Hyväksy ehdotukset.** Paina **Hyväksy** parhaalle ehdokkaalle. Aikajana päivittyy heti, ja loput ehdotukset lasketaan uudelleen. Jokaisen ratkaisun jälkeen aukeaa asiakasviestin luonnos. Voit muokata sitä ja painaa **Merkitse lähetetyksi**. Mitään ei lähetetä oikeasti.
5. **Lemmikkikäynti.** Yhdelle käynnille ei löydy ketään, koska asiakkaalla on lemmikki ja kaikki lemmikkejä sietävät siivoojat ovat varattuja. Sovellus kertoo syyn ja ehdottaa kahta vaihtoehtoista aikaa. Valitse toinen, jolloin käynti muuttuu keltaiseksi (*siirto ehdotettu*). Lopuksi hälytyspalkki muuttuu yhteenvedoksi ja **Loki** näyttää päivän tapahtumat.

## Käynnistys

Tarvitset Node.js:n (kehitetty versiolla 24).

```bash
npm install
npm run dev      # kehityspalvelin, http://localhost:5173
npm test         # Vitest-testit
npm run build    # tyyppitarkistus + tuotantobuild kansioon dist
npm run preview  # esikatsele tuotantobuild
```

## Tärkeimmät valinnat

- **Ei backendiä, tila on selaimessa.** Tila tallentuu selaimen localStorageen. Ylläpidettävää ei ole, arvioijat eivät sotke toistensa dataa, eikä demo ole yhteydessä ulkoisiin järjestelmiin. **Palauta demodata** palauttaa alkutilanteen.
- **Puhdas domain-kerros erillään käyttöliittymästä.** `src/domain` sisältää tyypit ja liiketoimintalogiikan ilman React-riippuvuuksia. `src/data` generoi deterministisen demodatan (kiinteä siemen), `src/state` yhdistää logiikan Reactiin (`useReducer` + Context) ja `src/ui` sisältää komponentit.
- **Ehdottomat rajoitteet erikseen pisteytyksestä.** Ehdokas suljetaan pois kokonaan, jos hän on poissa, käynti ei mahdu hänen päiväänsä (päällekkäisyys tai siirtymä), päivän työaika ylittyisi tai asiakkaalla on lemmikki eikä siivooja siedä lemmikkejä. Vain kelvolliset ehdokkaat pisteytetään (yhteensä 100 p): siirtymä 40, tuttuus 30, avain 20, kuormituksen tasaisuus 10.
- **Ylitöitä ei sallita.** Päivän käynnit ja siirtymät yhteensä saavat olla enintään 480 min. Raja on ehdoton eikä pisteytettävä.
- **Perustelut näkyvissä.** Jokainen pistemäärä perustellaan lyhyesti (esim. "+15 min siirtymä", "käynyt asiakkaalla 4 kertaa", "avain noudettava toimistolta"), ja hylätyille ehdokkaille näytetään hylkäyssyy.
- **Siirtymämalli.** Linnuntie × 1.4 / 20 km/h + 5 min, pyöristettynä ylöspäin viiteen minuuttiin. Päivä alkaa ja päättyy siivoojan kotialueelta.
- **Demodatan poikkeus.** Ainon tiistaissa on neljä 90 minuutin käyntiä: neljä 2 h käyntiä ja siirtymät ylittäisivät 480 minuutin rajan.

[TÄYDENNÄ: omat perustelut valinnoille ja se, mitä jätit tarkoituksella pois]

Jos sivu ei käynnisty selaimessa (esim. konsolissa `ERR_BLOCKED_BY_CLIENT`), jokin selainlaajennus estää skriptit. Kokeile incognito-ikkunaa tai poista laajennus käytöstä.

## Testaus

`npm test` ajaa Vitest-testit (124 kpl). Ne kattavat:

- **Demodata:** deterministisyys, määrät (10 siivoojaa, 50 asiakasta), ma–pe-päivät, ettei yhdelläkään ole päällekkäisiä käyntejä, ettei kenenkään työaika ylitä 480 min, ja että lemmikkiasiakkailla käy vain lemmikit sietävä siivooja.
- **Siirtymät ja pisteytys:** jokainen ehdoton rajoite, rajatapaus 480 min (sallittu) ja 485 min (hylätty), siirtymien vaikutus aikaikkunaan, pisteytyksen osat ja järjestys sekä demotilanteen lemmikkikäynti ilman ehdokasta.
- **Uudelleenjako:** poissaolon merkintä, ehdotukset, siivoojan asettaminen ja virheellisten pyyntöjen hylkäys, vaihtoehtoiset ajat, siirtoehdotus ja viestiluonnokset. Koko demotilanne (Aino sairastuu, parhaat ehdotukset hyväksytään, rajoitteet pitävät, lemmikkikäynnille tulee kaksi vaihtoehtoa) käydään läpi yhtenä testinä.
- **Tila ja tallennus:** reducer, localStorage-lataus ja -tallennus sekä rikkinäisen tai puuttuvan datan palautuminen demodataan.
- **Käyttöliittymän logiikka:** aikajanan asettelu sekä hälytys- ja yhteenvetotekstit.

Käyttöliittymäkomponentteja ei testata automaattisesti.

## Keskeneräistä ja jatkokehitys

- **Toistuvat sopimukset.** Käynnit ovat nyt yhden viikon demodataa. Toistuvia sopimuksia ja viikkojen rakentamista ei ole.
- **Käyntien venyminen kesken päivän.** Jos käynti venyy, seuraavien käyntien aikataulua ei päivitetä.
- **Oikea reititys.** Sovelluksessa on yksi näkymä, ei URL-osoitteita eri päiville tai käynneille.
- **Tietoturva.** Avainkoodeja ei ole demossa. Oikeassa tuotteessa ne salattaisiin ja näytettäisiin vain käynnin ajan.
- **Käyttäjäroolit ja kirjautuminen.** Demossa ei ole kirjautumista eikä rooleja.
- **Siivoojan mobiilinäkymä.** Näkymä on tehty työnjohtajan läppärille (vähintään 1280 px).
- **Todellinen viestien lähetys.** Viestiluonnokset ovat vain luonnoksia, ja "Merkitse lähetetyksi" kirjaa pelkän merkinnän.

[TÄYDENNÄ: oma priorisointi jatkokehitykselle]

## Lisenssi ja tekijä

[TÄYDENNÄ]
