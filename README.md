# Siivouksen työnjohto – demo

Demo kotisiivousyrityksen työnjohtajalle. Kaikki data on kuvitteellista.

## Linkit

- **Demo:** [TÄYDENNÄ: linkki]. Kirjautumista ei ole, joten käyttäjätunnusta tai salasanaa ei tarvita. Kaikki data on kuvitteellista.
- **Lähdekoodi:** [TÄYDENNÄ: linkki]

## Mikä ongelma ratkaistaan

Kotisiivouksessa sairastumiset selviävät aamulla, kun asiakkaat odottavat jo siivoojaa. Työnjohtaja joutuu käymään käsin läpi, kuka ehtii, ketä asiakas sietää ja kenellä on avain. Demo ehdottaa jokaiselle käynnille parhaan korvaajan perusteluineen ja luonnostelee asiakasviestin, jolloin uudelleenjako onnistuu alle tunnissa. Jos korvaajaa ei ole, demo ehdottaa kahta vaihtoehtoista aikaa.

Kotisiivouksessa siivooja ilmoittaa sairastumisestaan usein aamulla, ja hänen ensimmäinen käyntinsä alkaa tunnin tai kahden päästä. Työnjohtajan on löydettävä jokaiselle käynnille korvaaja, jolla on aikaa, joka ehtii kohteeseen, jolle ei kerry ylityötä ja joka sopii asiakkaalle (lemmikit, avaimen sijainti, tuttu siivooja), ja kerrottava muutoksista asiakkaille. Demo tekee tästä yhden ohjatun työnkulun: poissaolon merkitseminen, perustellut korvaajaehdotukset, vaihtoehtoiset ajat silloin kun korvaajaa ei löydy, asiakasviestien luonnokset ja tapahtumaloki.

## Kokeile demoa (5 askelta)

Sovellus avautuu tiistaihin 8.12.2026 tilanteessa, jossa Aino on jo sairastunut ja hänen neljä käyntiään odottavat käsittelyä. **Palauta demodata** palauttaa tämän alkutilanteen milloin tahansa.

1. **Aikajana.** Katso päivän aikajanaa: 10 siivoojaa, käynnit palkkeina ja siirtymät ohuina harmaina palkkeina. Klikkaa käyntiä, niin sivupaneeliin aukeavat asiakkaan tiedot, avain ja käyntihistoria.
2. **Aino on sairastunut.** Ainon rivillä lukee *Poissa*, hänen neljä käyntiään ovat rivillä *Ilman tekijää* ja ylhäällä on hälytyspalkki. Voit kokeilla poissaolon merkintää itse: klikkaa Ainon nimeä, valitse **Peru poissaolo tältä päivältä** (käynnit palaavat Ainolle) ja sen jälkeen **Merkitse poissaolevaksi tälle päivälle** ja vahvista modaalissa.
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

Perustelut:

- **Ei backendiä.** Tila on selaimessa (localStorage). Demossa ei ole ylläpidettävää palvelinta, arvioijat eivät sotke toistensa dataa, eikä demolla ole yhteyksiä ulkoisiin järjestelmiin.
- **Domain-kerros.** Liiketoimintalogiikka on erillisessä domain-kerroksessa puhtaina funktioina ilman React-riippuvuuksia. Se on testattavissa erikseen ja siirrettävissä esimerkiksi backendiin.
- **Rajoitteet ja pisteytys erikseen.** Ehdokas hylätään, jos hän on poissa, ei ehdi siirtymineen tai jos hänelle kertyisi ylityötä (yli 8 h), tai jos asiakkaalla on lemmikki ja siivooja ei voi työskennellä lemmikkien kanssa. Jäljelle jäävät pisteytetään siirtymän (40), tuttuuden (30), avaimen sijainnin (20) ja kuormituksen tasaisuuden (10) perusteella.
- **Näkyvät perustelut.** Ehdotukset perustellaan näkyvästi, ja myös hylkäyksen syyt näytetään. Työnjohtaja tekee päätöksen itse, ja hänen on voitava luottaa ehdotuksiin.
- **Uudelleenlaskenta.** Ehdotukset lasketaan uudelleen jokaisen hyväksynnän jälkeen, koska yksi hyväksyntä muuttaa muiden siivoojien vapaata aikaa.
- **Deterministinen demodata.** Siihen on rakennettu valmis tilanne, jossa näkyvät sekä onnistunut uudelleenjako että tapaus, jossa korvaajaa ei löydy.

Jos sivu ei käynnisty selaimessa (esim. konsolissa `ERR_BLOCKED_BY_CLIENT`), jokin selainlaajennus estää skriptit. Kokeile incognito-ikkunaa tai poista laajennus käytöstä.

## Testaus

`npm test` ajaa Vitest-testit (140 kpl). Ne kattavat:

- **Demodata:** deterministisyys, määrät (10 siivoojaa, 50 asiakasta), ma–pe-päivät, ettei yhdelläkään ole päällekkäisiä käyntejä, ettei kenenkään työaika ylitä 480 min, ja että lemmikkiasiakkailla käy vain lemmikit sietävä siivooja.
- **Siirtymät ja pisteytys:** jokainen ehdoton rajoite, rajatapaus 480 min (sallittu) ja 485 min (hylätty), siirtymien vaikutus aikaikkunaan, pisteytyksen osat ja järjestys sekä demotilanteen lemmikkikäynti ilman ehdokasta.
- **Uudelleenjako:** poissaolon merkintä, ehdotukset, siivoojan asettaminen ja virheellisten pyyntöjen hylkäys, vaihtoehtoiset ajat, siirtoehdotus ja viestiluonnokset. Koko demotilanne (Aino sairastuu, parhaat ehdotukset hyväksytään, rajoitteet pitävät, lemmikkikäynnille tulee kaksi vaihtoehtoa) käydään läpi yhtenä testinä.
- **Tila ja tallennus:** reducer, localStorage-lataus ja -tallennus sekä rikkinäisen tai puuttuvan datan palautuminen demodataan.
- **Käyttöliittymän logiikka:** aikajanan asettelu sekä hälytys- ja yhteenvetotekstit.

Käyttöliittymäkomponentteja ei testata automaattisesti.

Regressiotestit varmistavat, että domain-funktiot eivät muokkaa syötettään (testi ajetaan syvästi jäädytetyllä datalla) ja että demodatan palautus palauttaa alkutilanteen. Selaimeen tallennettu tila on versioitu ja validoidaan latauksen yhteydessä, jotta sovelluksen vanha tai rikkinäinen tila ei voi rikkoa demoa. Demo vaatii JavaScriptin; esimerkiksi NoScript-laajennus estää sen toiminnan.

## Keskeneräistä ja jatkokehitys

Tärkeysjärjestyksessä:

1. **Kytkentä oikeaan toiminnanohjausjärjestelmään ja käyttäjäroolit.** Ilman niitä demo ei ole käyttökelpoinen.
2. **Käynnin venyminen kesken päivän** ja siitä seuraavat myöhästymiset. Tämä on poissaoloja yleisempi poikkeus.
3. **Avainhallinnan tietoturva:** avainkoodit salattuina ja näkyvissä vain käynnin ajan.
4. **Asiakasviestien todellinen lähetys** ja asiakkaan vastauksen käsittely. Nyt viestit ovat luonnoksia, ja "Merkitse lähetetyksi" kirjaa pelkän merkinnän.
5. **Oikea reititys** linnuntie-arvion sijaan sekä **siivoojan mobiilinäkymä.** Näkymä on nyt tehty työnjohtajan läppärille (vähintään 1280 px).

Lisäksi: toistuvia sopimuksia ei ole (käynnit ovat yhden viikon demodataa), eikä sovelluksessa ole URL-osoitteita eri päiville tai käynneille.

## Ajankäyttö

Demoon käytettiin noin 2 tuntia.

## Lisenssi ja tekijä

MIT-lisenssi, ks. [LICENSE](LICENSE). Tekijä: Lauri Laaksonen.
