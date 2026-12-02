/** Rufzeichen-Präfix zu DXCC-Land, mit einer kleinen Flagge als SVG. */

const NS = "http://www.w3.org/2000/svg";
const MODIFIER = new Set(["P", "M", "MM", "AM", "QRP", "A", "PM", "LH", "N", "T", "R"]);

const list = [];

function add(prefixes, iso, name, spec) {
  for (const prefix of prefixes.split(/\s+/)) {
    if (prefix) list.push({ prefix, iso, name, spec });
  }
}

add("1A", "SM", "Malteserorden", "H:#FFFFFF:#D4AF37");
add("1S", "SP", "Spratly", "H:#0038A8:#CE1126:#FFFFFF");
add("3A", "MC", "Monaco", "H:#FFFFFF:#CE1126");
add("3B6 3B7", "MU", "Agalega und St. Brandon", "H:#EA2839:#1A206D:#00A551:#FFD500");
add("3B8", "MU", "Mauritius", "H:#EA2839:#1A206D:#00A551:#FFD500");
add("3B9", "MU", "Rodriguez", "H:#EA2839:#1A206D:#00A551:#FFD500");
add("3C0", "GQ", "Annobon", "H:#3E9A00:#FFFFFF:#E32118:#0097D5");
add("3C", "GQ", "Äquatorialguinea", "H:#3E9A00:#FFFFFF:#E32118");
add("3D2C", "FJ", "Conway-Riff", "N:#012169:#FFFFFF:#C8102E");
add("3D2R", "FJ", "Rotuma", "N:#012169:#FFFFFF:#C8102E");
add("3D2", "FJ", "Fidschi", "N:#012169:#FFFFFF:#C8102E");
add("3DA", "SZ", "Eswatini", "H:#3E5EB9:#FFD900:#B10C0C:#FFD900:#3E5EB9");
add("3V", "TN", "Tunesien", "H:#E70013:#FFFFFF:#E70013");
add("3W XV", "VN", "Vietnam", "H:#DA251D:#FFCD00:#DA251D");
add("3X", "GN", "Guinea", "V:#CE1126:#FCD116:#009460");
add("4J", "AZ", "Aserbaidschan", "H:#00B5E2:#EF3340:#509E2F");
add("4L", "GE", "Georgien", "H:#FFFFFF:#FF0000");
add("4O", "ME", "Montenegro", "H:#D4AF37:#C40308");
add("4S", "LK", "Sri Lanka", "H:#FFBE29:#8D153A:#EB7400:#00534E");
add("4X 4Z", "IL", "Israel", "IL");
add("5A", "LY", "Libyen", "H:#E70013:#000000:#239E46");
add("5B", "CY", "Zypern", "H:#FFFFFF:#D57800");
add("5H", "TZ", "Tansania", "H:#1EB53A:#FCD116:#000000:#00A3DD");
add("5N", "NG", "Nigeria", "V:#008751:#FFFFFF:#008751");
add("5R", "MG", "Madagaskar", "H:#FFFFFF:#FC3D32:#007E3A");
add("5T", "MR", "Mauretanien", "H:#006233:#FFD700:#D21034");
add("5U", "NE", "Niger", "H:#E05206:#FFFFFF:#0DB02B");
add("5V", "TG", "Togo", "H:#006A4E:#FFCE00:#D21034:#006A4E:#FFCE00");
add("5W", "WS", "Samoa", "H:#CE1126:#002B7F:#FFFFFF");
add("5X", "UG", "Uganda", "H:#000000:#FCDC04:#D90000:#FCDC04:#000000");
add("5Z", "KE", "Kenia", "H:#000000:#BB0000:#006600");
add("6W", "SN", "Senegal", "V:#00853F:#FDEF42:#E31B23");
add("6Y", "JM", "Jamaika", "H:#F7D116:#009B3A:#000000");
add("7O", "YE", "Jemen", "H:#CE1126:#FFFFFF:#000000");
add("7P", "LS", "Lesotho", "H:#00209F:#FFFFFF:#009543");
add("7Q", "MW", "Malawi", "H:#000000:#CE1126:#339E35");
add("7X", "DZ", "Algerien", "V:#006233:#FFFFFF:#D21034");
add("8P", "BB", "Barbados", "V:#00267F:#FFC726:#00267F");
add("8Q", "MV", "Malediven", "H:#D21034:#007E3A:#FFFFFF");
add("8R", "GY", "Guyana", "H:#009E49:#FFFFFF:#FCD116:#000000:#CE1126");
add("9A", "HR", "Kroatien", "H:#FF0000:#FFFFFF:#171796");
add("9G", "GH", "Ghana", "H:#CE1126:#FCD116:#006B3F");
add("9H", "MT", "Malta", "V:#FFFFFF:#CF142B");
add("9J", "ZM", "Sambia", "H:#198A00:#EF3340:#000000:#EF7D00");
add("9K", "KW", "Kuwait", "H:#007A3D:#FFFFFF:#CE1126");
add("9L", "SL", "Sierra Leone", "H:#1EB53A:#FFFFFF:#0072C6");
add("9M6 9M8", "MY", "Ostmalaysia", "H:#CC0001:#FFFFFF:#010066");
add("9M0", "SP", "Spratly", "H:#0038A8:#CE1126:#FFFFFF");
add("9M", "MY", "Westmalaysia", "H:#CC0001:#FFFFFF:#010066");
add("9N", "NP", "Nepal", "H:#DC143C:#003893:#DC143C");
add("9Q", "CD", "Kongo (Kinshasa)", "H:#007FFF:#F7D618:#CE1021");
add("9U", "BI", "Burundi", "H:#CE1126:#FFFFFF:#1EB53A");
add("9V", "SG", "Singapur", "H:#EF3340:#FFFFFF");
add("9X", "RW", "Ruanda", "H:#00A1DE:#FAD201:#20603D");
add("9Y", "TT", "Trinidad und Tobago", "H:#DA1A35:#FFFFFF:#000000");
add("A2", "BW", "Botswana", "H:#75AADB:#FFFFFF:#000000");
add("A3", "TO", "Tonga", "H:#C10000:#FFFFFF");
add("A4", "OM", "Oman", "H:#DB161B:#FFFFFF:#008000");
add("A5", "BT", "Bhutan", "H:#FFCC00:#FF4E12");
add("A6", "AE", "Vereinigte Arabische Emirate", "V:#FF0000:#00732F:#FFFFFF:#000000");
add("A7", "QA", "Katar", "V:#8A1538:#FFFFFF");
add("A9", "BH", "Bahrain", "H:#FFFFFF:#CE1126");
add("AP", "PK", "Pakistan", "PK");
add("BS7H", "CN", "Scarborough-Riff", "CN");
add("BV", "TW", "Taiwan", "H:#FE0000:#FFFFFF:#000095");
add("BY BA BD BG BI BL BT BZ", "CN", "China", "CN");
add("C3", "AD", "Andorra", "V:#0018A8:#FCD116:#D0103A");
add("C5", "GM", "Gambia", "H:#CE1126:#FFFFFF:#0C1C8C:#FFFFFF:#3A7728");
add("C6", "BS", "Bahamas", "H:#00ABC8:#FFC72C:#00778B");
add("C9", "MZ", "Mosambik", "H:#007168:#000000:#FCE100:#FFFFFF:#D21034");
add("CE0X", "CL", "San Felix", "CE");
add("CE0Y CE0Z", "CL", "Juan Fernandez", "CE");
add("CE0", "CL", "Osterinsel", "CE");
add("CE", "CL", "Chile", "CE");
add("CN", "MA", "Marokko", "H:#C1272D:#006233");
add("CP", "BO", "Bolivien", "H:#D52B1E:#F9E300:#007934");
add("CT3", "PT", "Madeira", "V:#006600:#FF0000:#FFCC00");
add("CU", "PT", "Azoren", "V:#006600:#FF0000:#FFCC00");
add("CT", "PT", "Portugal", "V:#006600:#FF0000:#FFCC00");
add("CX", "UY", "Uruguay", "H:#FFFFFF:#0038A8:#FFFFFF");
add("D2", "AO", "Angola", "H:#CC0000:#000000:#FFCC00");
add("D4", "CV", "Kap Verde", "H:#003893:#FFFFFF:#CF2027:#FFFFFF:#003893");
add("D6", "KM", "Komoren", "H:#FFD100:#FFFFFF:#3A75C4:#CE1126");
add("DA DB DC DD DE DF DG DH DI DJ DK DL DM DN DO DP DQ DR", "DE", "Deutschland", "H:#000000:#DD0000:#FFCE00");
add("DU 4D 4E 4F 4G 4H 4I", "PH", "Philippinen", "H:#0038A8:#CE1126:#FFFFFF");
add("E3", "ER", "Eritrea", "H:#3C8BDC:#43B02A:#C8102E");
add("E4", "PS", "Palästina", "H:#000000:#FFFFFF:#007A3D");
add("E5", "CK", "Südliche Cookinseln", "N:#012169:#FFFFFF:#C8102E");
add("E6", "NU", "Niue", "H:#FCD116:#012169");
add("E7", "BA", "Bosnien und Herzegowina", "H:#002395:#FECB00:#002395");
add("EA6", "ES", "Balearen", "ES");
add("EA8", "ES", "Kanarische Inseln", "ES");
add("EA9", "ES", "Ceuta und Melilla", "ES");
add("EA EB EC ED EE EF EG EH AM AN AO", "ES", "Spanien", "ES");
add("EI EJ", "IE", "Irland", "V:#169B62:#FFFFFF:#FF883E");
add("EK", "AM", "Armenien", "H:#D90012:#0033A0:#F2A800");
add("EL", "LR", "Liberia", "H:#BF0A30:#FFFFFF:#002868");
add("EP EQ", "IR", "Iran", "H:#239F40:#FFFFFF:#DA0000");
add("ER", "MD", "Moldau", "V:#003DA5:#FFD200:#CC0000");
add("ES", "EE", "Estland", "H:#0072CE:#000000:#FFFFFF");
add("ET", "ET", "Äthiopien", "H:#078930:#FCDD09:#DA121A");
add("EU EW", "BY", "Belarus", "H:#CF101A:#007D3A");
add("EX", "KG", "Kirgisistan", "H:#E8112D:#FFEF00");
add("EY", "TJ", "Tadschikistan", "H:#CC0000:#FFFFFF:#006600");
add("EZ", "TM", "Turkmenistan", "H:#00843D:#FFFFFF:#D22630");
add("FG", "GP", "Guadeloupe", "V:#002395:#FFFFFF:#ED2939");
add("FH", "YT", "Mayotte", "V:#002395:#FFFFFF:#ED2939");
add("FJ", "BL", "St. Barthelemy", "V:#002395:#FFFFFF:#ED2939");
add("FK", "NC", "Neukaledonien", "V:#002395:#FFFFFF:#ED2939");
add("FM", "MQ", "Martinique", "V:#002395:#FFFFFF:#ED2939");
add("FO", "PF", "Französisch-Polynesien", "V:#002395:#FFFFFF:#ED2939");
add("FP", "PM", "St. Pierre und Miquelon", "V:#002395:#FFFFFF:#ED2939");
add("FR", "RE", "Reunion", "V:#002395:#FFFFFF:#ED2939");
add("FS", "MF", "St. Martin", "V:#002395:#FFFFFF:#ED2939");
add("FT5W", "TF", "Crozet", "V:#002395:#FFFFFF:#ED2939");
add("FT5X", "TF", "Kerguelen", "V:#002395:#FFFFFF:#ED2939");
add("FT5Z", "TF", "Amsterdam und St. Paul", "V:#002395:#FFFFFF:#ED2939");
add("FW", "WF", "Wallis und Futuna", "V:#002395:#FFFFFF:#ED2939");
add("FY", "GF", "Französisch-Guayana", "V:#002395:#FFFFFF:#ED2939");
add("F TM", "FR", "Frankreich", "V:#002395:#FFFFFF:#ED2939");
add("GD GT MD 2D", "IM", "Isle of Man", "IOM");
add("GI GN MI 2I", "GB", "Nordirland", "NIR");
add("GJ GH MJ 2J", "JE", "Jersey", "JEY");
add("GM GS MM 2M", "GB", "Schottland", "SCO");
add("GU GP MU 2U", "GG", "Guernsey", "GGY");
add("GW GC MW 2W", "GB", "Wales", "WALES");
add("G GX M 2E", "GB", "England", "ENG");
add("H4", "SB", "Salomonen", "H:#0051BA:#FCD116:#215B33");
add("HA HG", "HU", "Ungarn", "H:#CE2939:#FFFFFF:#477050");
add("HB0", "LI", "Liechtenstein", "H:#002B7F:#CE1126");
add("HB", "CH", "Schweiz", "P:#FF0000:#FFFFFF");
add("HC8", "EC", "Galapagos", "H:#FFD100:#0033A0:#EF3340");
add("HC HD", "EC", "Ecuador", "H:#FFD100:#0033A0:#EF3340");
add("HH", "HT", "Haiti", "H:#00209F:#FFFFFF:#D21034");
add("HI", "DO", "Dominikanische Republik", "H:#002D62:#FFFFFF:#CE1126");
add("HK0A", "CO", "San Andres", "H:#FCD116:#003893:#CE1126");
add("HK0M", "CO", "Malpelo", "H:#FCD116:#003893:#CE1126");
add("HK", "CO", "Kolumbien", "H:#FCD116:#003893:#CE1126");
add("HL DS", "KR", "Südkorea", "KR");
add("HP", "PA", "Panama", "H:#DA121A:#FFFFFF:#072357");
add("HR", "HN", "Honduras", "H:#0073CF:#FFFFFF:#0073CF");
add("HS", "TH", "Thailand", "H:#A51931:#F4F5F8:#2D2A4A:#F4F5F8:#A51931");
add("HV", "VA", "Vatikan", "V:#FFE000:#FFFFFF");
add("HZ 7Z", "SA", "Saudi-Arabien", "H:#006C35:#FFFFFF");
add("J2", "DJ", "Dschibuti", "H:#6AB2E7:#12AD2B:#FFFFFF");
add("J3", "GD", "Grenada", "H:#CE1126:#FCD116:#007A5E");
add("J5", "GW", "Guinea-Bissau", "H:#CE1126:#FCD116:#009E49:#000000");
add("J6", "LC", "St. Lucia", "H:#66CCFF:#FFFFFF:#000000:#FCD116");
add("J7", "DM", "Dominica", "H:#006B3F:#FCD116:#000000:#FFFFFF:#D50032");
add("J8", "VC", "St. Vincent", "H:#009E60:#FCD116:#0072C6");
add("JD1", "JP", "Ogasawara", "C:#FFFFFF:#BC002D");
add("JA JB JC JD JE JF JG JH JI JJ JK JL JM JN JO JP JQ JR JS 7J 7K 7L 7M 7N", "JP", "Japan", "C:#FFFFFF:#BC002D");
add("JT JU", "MN", "Mongolei", "V:#DA2032:#0066B3:#DA2032");
add("JW", "SJ", "Svalbard", "N:#BA0C2F:#FFFFFF:#00205B");
add("JX", "SJ", "Jan Mayen", "N:#BA0C2F:#FFFFFF:#00205B");
add("JY", "JO", "Jordanien", "H:#000000:#FFFFFF:#007A3D");
add("KH0", "MP", "Nördliche Marianen", "N:#012169:#FFFFFF:#C8102E");
add("KH2", "GU", "Guam", "N:#012169:#FFFFFF:#C8102E");
add("KH4", "UM", "Midway", "US");
add("KH6 AH6 NH6 WH6", "US", "Hawaii", "US");
add("KH8", "AS", "Amerikanisch-Samoa", "US");
add("KH9", "UM", "Wake", "US");
add("KL7 AL7 NL7 WL7", "US", "Alaska", "US");
add("KP2", "VI", "Amerikanische Jungferninseln", "US");
add("KP4 NP4 WP4", "US", "Puerto Rico", "US");
add("KP5", "US", "Desecheo", "US");
add("LA LB LC LN", "NO", "Norwegen", "N:#BA0C2F|#FFFFFF|#00205B");
add("LU", "AR", "Argentinien", "H:#74ACDF:#FFFFFF:#74ACDF");
add("LX", "LU", "Luxemburg", "H:#EA141D:#FFFFFF:#00A3E0");
add("LY", "LT", "Litauen", "H:#FDB913:#006A44:#C1272D");
add("LZ", "BG", "Bulgarien", "H:#FFFFFF:#00966E:#D62612");
add("OA OB", "PE", "Peru", "V:#D91023:#FFFFFF:#D91023");
add("OD", "LB", "Libanon", "H:#ED1C24:#FFFFFF:#00A651");
add("OE", "AT", "Österreich", "H:#ED2939:#FFFFFF:#ED2939");
add("OH0 OF0", "AX", "Aland", "N:#003580:#FFD100:#AF0E2C");
add("OJ0", "FI", "Market Reef", "N:#003580:#FFD100");
add("OH OF OG OI", "FI", "Finnland", "N:#FFFFFF:#003580");
add("OK OL", "CZ", "Tschechien", "H:#FFFFFF|#D7141A|#11457E");
add("OM", "SK", "Slowakei", "H:#FFFFFF|#0B4EA2|#EE1C25");
add("ON OO OQ OR OT", "BE", "Belgien", "V:#000000:#FAE042:#ED2939");
add("OX", "GL", "Grönland", "H:#FFFFFF:#D00C33");
add("OY", "FO", "Färöer", "N:#FFFFFF:#0033A0:#ED2939");
add("OZ", "DK", "Dänemark", "N:#C60C30|#FFFFFF");
add("P4", "AW", "Aruba", "H:#418FDE:#FFD100");
add("PJ2 PJ9", "CW", "Curacao", "H:#002B7F:#F9E814");
add("PJ4", "BQ", "Bonaire", "H:#012A87:#FFFFFF:#F9E814");
add("PJ5 PJ6", "BQ", "Saba und St. Eustatius", "H:#012A87:#FFFFFF:#F9E814");
add("PJ7", "SX", "Sint Maarten", "H:#D32011|#FFFFFF|#002B7F");
add("PA PB PC PD PE PF PH PI", "NL", "Niederlande", "H:#AE1C28:#FFFFFF:#21468B");
add("PY0F PY0T", "BR", "Fernando de Noronha", "BR");
add("PY0S", "BR", "St. Peter und Paul", "BR");
add("PP PQ PR PS PT PU PV PW PY", "BR", "Brasilien", "BR");
add("PZ", "SR", "Suriname", "H:#377E3F:#FFFFFF:#B40A2D|#FFFFFF|#ECC81D");
add("S0", "EH", "Westsahara", "H:#000000:#007A3D:#FFFFFF|#C4111B");
add("S5", "SI", "Slowenien", "H:#FFFFFF|#0000FF|#FF0000");
add("S7", "SC", "Seychellen", "H:#003F87|#FCD856|#007A3D|#D62828|#007A3D");
add("S9", "ST", "São Tomé und Príncipe", "H:#12AD2B|#FFCE00|#D21034|#000000");
add("SA SB SC SD SE SF SG SH SI SJ SK SL SM", "SE", "Schweden", "N:#006AA7|#FECC00");
add("SP SQ 3Z HF SN", "PL", "Polen", "H:#FFFFFF|#DC143C");
add("ST", "SD", "Sudan", "H:#D21034|#FFFFFF|#000000|#007229");
add("SU", "EG", "Ägypten", "H:#CE1126|#FFFFFF|#000000");
add("SV5", "GR", "Dodekanes", "GR");
add("SV9", "GR", "Kreta", "GR");
add("SV SW SX SY SZ", "GR", "Griechenland", "GR");
add("T2", "TV", "Tuvalu", "N:#012169|#FFFFFF|#C8102E");
add("T30", "KI", "West-Kiribati", "H:#C8102E|#FFCD00|#00247D|#FFFFFF");
add("T31", "KI", "Zentral-Kiribati", "H:#C8102E|#FFCD00|#00247D|#FFFFFF");
add("T32", "KI", "Ost-Kiribati", "H:#C8102E|#FFCD00|#00247D|#FFFFFF");
add("T33", "KI", "Banaba", "H:#C8102E|#FFCD00|#00247D|#FFFFFF");
add("T7", "SM", "San Marino", "H:#FFFFFF|#5EB6E4");
add("T8", "PW", "Palau", "C:#4AADD6|#FFDE00");
add("TA TB TC YM", "TR", "Türkei", "TR");
add("TF", "IS", "Island", "N:#02529C|#FFFFFF|#DC1E35");
add("TG", "GT", "Guatemala", "V|#4997D0|#FFFFFF|#4997D0");
add("TI9", "CR", "Kokosinsel", "H:#002B7F|#FFFFFF|#CE1126");
add("TI TE", "CR", "Costa Rica", "H:#002B7F|#FFFFFF|#CE1126");
add("TJ", "CM", "Kamerun", "V|#007A5E|#FCD116|#CE1126");
add("TK", "FR", "Korsika", "V|#002395|#FFFFFF|#ED2939");
add("TL", "CF", "Zentralafrika", "H|#003082|#FFFFFF|#289728|#FFCE00|#D21034");
add("TN", "CG", "Kongo (Brazzaville)", "H|#009543|#FBDE4A|#DC241F");
add("TR", "GA", "Gabun", "H|#009E60|#FCD116|#3A75C4");
add("TT", "TD", "Tschad", "V|#002664|#FECB00|#C60C30");
add("TU", "CI", "Elfenbeinküste", "V|#FF8200|#FFFFFF|#009A44");
add("TY", "BJ", "Benin", "H|#008751|#FCD116|#E8112D");
add("TZ", "ML", "Mali", "V|#14B53A|#FCD116|#CE1126");
add("UA2 RA2", "RU", "Kaliningrad", "H|#FFFFFF|#0039A6|#D52B1E");
add("UK", "UZ", "Usbekistan", "H|#1EB53A|#FFFFFF|#0099B5|#CE1126");
add("UN", "KZ", "Kasachstan", "C|#00AFCA|#FFD200");
add("UR US UT UU UV UW UX UY UZ EM EN EO", "UA", "Ukraine", "H|#005BBB|#FFD500");
add("V2", "AG", "Antigua und Barbuda", "H|#CE1126|#FFFFFF|#0072C6|#FCD116|#000000");
add("V3", "BZ", "Belize", "H|#003F87|#D21034");
add("V4", "KN", "St. Kitts und Nevis", "H|#009E49|#000000|#CE1126|#FFD100|#FFFFFF");
add("V5", "NA", "Namibia", "H|#003580|#FFCE00|#D21034|#009543|#FFFFFF");
add("V6", "FM", "Mikronesien", "C|#75B2DD|#FFFFFF");
add("V7", "MH", "Marshallinseln", "H|#003893|#FFFFFF|#DD7500");
add("V8", "BN", "Brunei", "H|#F7E017|#FFFFFF|#000000|#FFFFFF|#CF1126");
add("VE VA VY VO", "CA", "Kanada", "CA");
add("VK9C", "AU", "Kokosinseln", "AU");
add("VK9L", "AU", "Lord Howe", "AU");
add("VK9M", "AU", "Mellish-Riff", "AU");
add("VK9N", "AU", "Norfolk", "AU");
add("VK9W", "AU", "Willis-Inseln", "AU");
add("VK9X", "AU", "Weihnachtsinsel", "AU");
add("VK AX VI", "AU", "Australien", "AU");
add("VP2E", "AI", "Anguilla", "N|#012169|#FFFFFF|#C8102E");
add("VP2M", "MS", "Montserrat", "N|#012169|#FFFFFF|#C8102E");
add("VP2V", "VG", "Britische Jungferninseln", "N|#012169|#FFFFFF|#C8102E");
add("VP5", "TC", "Turks- und Caicosinseln", "N|#012169|#FFFFFF|#C8102E");
add("VP8", "FK", "Falklandinseln", "N|#012169|#FFFFFF|#C8102E");
add("VP9", "BM", "Bermuda", "N|#012169|#FFFFFF|#C8102E");
add("VQ9", "IO", "Chagos", "N|#012169|#FFFFFF|#C8102E");
add("VR", "HK", "Hongkong", "H|#DE2910|#FFFFFF");
add("VU4", "IN", "Andamanen und Nikobaren", "IN");
add("VU7", "IN", "Lakshadweep", "IN");
add("VU", "IN", "Indien", "IN");
add("XE XF", "MX", "Mexiko", "V|#006847|#FFFFFF|#CE1126");
add("XT", "BF", "Burkina Faso", "H|#EF2B2D|#FCD116|#009E49");
add("XU", "KH", "Kambodscha", "H|#032EA1|#E00025|#032EA1");
add("XW", "LA", "Laos", "H|#CE1126|#002868|#CE1126");
add("XX9", "MO", "Macau", "H|#067662|#FFFFFF|#FFDF1E");
add("XZ", "MM", "Myanmar", "H|#FECB00|#34B233|#EA2839");
add("YB YC YD YE YF YG YH", "ID", "Indonesien", "H|#FF0000|#FFFFFF");
add("YI", "IQ", "Irak", "H|#CE1126|#FFFFFF|#000000");
add("YJ", "VU", "Vanuatu", "H|#D21034|#000000|#FDCE12|#009543");
add("YK", "SY", "Syrien", "H|#CE1126|#FFFFFF|#000000");
add("YL", "LV", "Lettland", "H|#9E3039|#FFFFFF|#9E3039");
add("YN", "NI", "Nicaragua", "H|#0067C6|#FFFFFF|#0067C6");
add("YO YP", "RO", "Rumänien", "V|#002B7F|#FCD116|#CE1126");
add("YS", "SV", "El Salvador", "H|#0F47AF|#FFFFFF|#0F47AF");
add("YT YU", "RS", "Serbien", "H|#C6363C|#0C4076|#FFFFFF");
add("YV YW 4M", "VE", "Venezuela", "H|#FFCC00|#0033A0|#CF142B");
add("Z2", "ZW", "Simbabwe", "H|#006400|#FFD200|#D40000|#000000|#FFFFFF");
add("Z3", "MK", "Nordmazedonien", "H|#D20000|#FFE600");
add("Z6", "XK", "Kosovo", "H|#244AA5|#D0A650|#FFFFFF|#244AA5|#D21034");
add("Z8", "SS", "Südsudan", "H|#000000|#D21034|#FFFFFF|#078930|#0F47AF");
add("ZA", "AL", "Albanien", "H|#E41E20|#000000|#E41E20");
add("ZB", "GI", "Gibraltar", "H|#FFFFFF|#DA121A|#FFFFFF");
add("ZD7", "SH", "St. Helena", "N|#012169|#FFFFFF|#C8102E");
add("ZD8", "SH", "Ascension", "N|#012169|#FFFFFF|#C8102E");
add("ZD9", "SH", "Tristan da Cunha", "N|#012169|#FFFFFF|#C8102E");
add("ZF", "KY", "Kaimaninseln", "N|#012169|#FFFFFF|#C8102E");
add("ZK3", "TK", "Tokelau", "N|#012169|#FFFFFF|#C8102E");
add("ZL7", "NZ", "Chatham-Inseln", "NZ");
add("ZL8", "NZ", "Kermadec", "NZ");
add("ZL9", "NZ", "Auckland- und Campbell-Inseln", "NZ");
add("ZL", "NZ", "Neuseeland", "NZ");
add("ZP", "PY", "Paraguay", "H|#D52B1E|#FFFFFF|#0038A8");
add("ZS ZR ZT ZU", "ZA", "Südafrika", "ZA");

const ASIA = ["0", "8", "9"];
const RU = ["R", "RA", "RB", "RC", "RD", "RE", "RF", "RG", "RH", "RI", "RJ", "RK", "RL", "RM", "RN", "RO", "RQ", "RR", "RS", "RT", "RU", "RV", "RW", "RX", "RY", "RZ", "UA", "UB", "UC", "UD", "UE", "UF", "UG", "UH", "UI"];
for (const prefix of RU) {
  for (const digit of ASIA) add(`${prefix}${digit}`, "RU", "Asiatisches Russland", "H:#FFFFFF:#0039A6:#D52B1E");
  add(prefix, "RU", "Europäisches Russland", "H:#FFFFFF:#0039A6:#D52B1E");
}
add("AA AB AC AD AE AF AG AH AI AJ AK AL K KA KB KC KD KE KF KG KH KI KJ KK KL KM KN KO KP KQ KR KS KT KU KV KW KX KY KZ N W", "US", "USA", "US");

const byPrefix = new Map();
const ordered = [...list].sort((a, b) => b.prefix.length - a.prefix.length || a.prefix.localeCompare(b.prefix));
for (const row of ordered) {
  if (!byPrefix.has(row.prefix)) byPrefix.set(row.prefix, row);
}

function lookup(token) {
  const text = String(token || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  for (let size = Math.min(5, text.length); size >= 1; size -= 1) {
    const hit = byPrefix.get(text.slice(0, size));
    if (hit) return { name: hit.name, iso: hit.iso, spec: hit.spec };
  }
  return null;
}

function portableBase(call) {
  const parts = call.split("/");
  if (parts.length < 2) return call;
  const [left, right] = parts;
  if (MODIFIER.has(right) || /^\d$/.test(right)) return left;
  if (MODIFIER.has(left) || /^\d$/.test(left)) return right;
  const leftCall = /\d/.test(left);
  const rightCall = /\d/.test(right);
  if (leftCall && !rightCall) return right;
  if (rightCall && !leftCall) return left;
  return right.length < left.length ? right : left;
}

export function countryOf(call) {
  return lookup(portableBase(String(call || "").toUpperCase()));
}

function callToken(part) {
  if (!part || part === "CQ" || part.startsWith("CQ")) return "";
  if (/^(RR73|RRR|73|QRZ|DE)$/.test(part)) return "";
  if (/^[A-R]{2}\d{2}$/.test(part)) return "";
  if (/^R?[+-]\d{2}$/.test(part)) return "";
  if (!/^[A-Z0-9]+(?:\/[A-Z0-9]+)?$/.test(part)) return "";
  if (!/\d/.test(part) || !/[A-Z]/.test(part)) return "";
  return part;
}

export function countriesIn(message) {
  const seen = new Set();
  const found = [];
  for (const part of String(message || "").toUpperCase().split(/\s+/)) {
    const call = callToken(part);
    if (!call) continue;
    const country = countryOf(call);
    if (!country || seen.has(country.name)) continue;
    seen.add(country.name);
    found.push(country);
  }
  return found;
}

function node(name, attrs, parent) {
  const item = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, value);
  if (parent) parent.append(item);
  return item;
}

function rect(parent, x, y, w, h, fill) {
  node("rect", { x, y, width: w, height: h, fill }, parent);
}

function star(parent, cx, cy, r, fill) {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? r * 0.4 : r;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
  }
  node("polygon", { points: points.join(" "), fill }, parent);
}

function specColors(spec) {
  return spec.split(/[:|]/).slice(1).filter(Boolean);
}

function paintBands(svg, spec, vertical) {
  const colors = specColors(spec);
  colors.forEach((color, index) => {
    if (vertical) rect(svg, (60 / colors.length) * index, 0, 60 / colors.length, 40, color);
    else rect(svg, 0, (40 / colors.length) * index, 60, 40 / colors.length, color);
  });
}

function paintNordic(svg, spec) {
  const [bg, a, b] = specColors(spec);
  rect(svg, 0, 0, 60, 40, bg);
  const cross = b || a;
  const edge = b ? a : "";
  if (edge) {
    rect(svg, 16, 0, 14, 40, edge);
    rect(svg, 0, 13, 60, 14, edge);
  }
  rect(svg, 18, 0, 10, 40, cross);
  rect(svg, 0, 15, 60, 10, cross);
}

function paint(svg, spec) {
  if (!spec) {
    rect(svg, 0, 0, 60, 40, "#667085");
    return;
  }
  if (spec.startsWith("H")) {
    paintBands(svg, spec, false);
    return;
  }
  if (spec.startsWith("V")) {
    paintBands(svg, spec, true);
    return;
  }
  if (spec.startsWith("N")) {
    paintNordic(svg, spec);
    return;
  }
  if (spec.startsWith("C")) {
    const [bg, dot] = specColors(spec);
    rect(svg, 0, 0, 60, 40, bg);
    node("circle", { cx: 30, cy: 20, r: 11, fill: dot }, svg);
    return;
  }
  if (spec.startsWith("P")) {
    const [bg, plus] = specColors(spec);
    rect(svg, 0, 0, 60, 40, bg);
    rect(svg, 24, 6, 12, 28, plus);
    rect(svg, 16, 14, 28, 12, plus);
    return;
  }
  if (spec === "US") {
    for (let i = 0; i < 13; i += 1) rect(svg, 0, (40 / 13) * i, 60, 40 / 13, i % 2 ? "#FFFFFF" : "#B22234");
    rect(svg, 0, 0, 26, (40 / 13) * 7, "#3C3B6E");
    return;
  }
  if (spec === "GB" || spec === "AU" || spec === "NZ") {
    if (spec === "GB") paintUnion(svg, 0, 0, 60, 40);
    else {
      rect(svg, 0, 0, 60, 40, "#012169");
      paintUnion(svg, 0, 0, 30, 20);
      if (spec === "AU") {
        star(svg, 16, 30, 3.2, "#FFFFFF");
        star(svg, 44, 12, 2.2, "#FFFFFF");
        star(svg, 50, 22, 2.2, "#FFFFFF");
        star(svg, 46, 32, 2.4, "#FFFFFF");
        star(svg, 38, 28, 1.8, "#FFFFFF");
      } else {
        star(svg, 48, 10, 2.4, "#CC142B");
        star(svg, 50, 24, 2.2, "#CC142B");
        star(svg, 42, 30, 2.2, "#CC142B");
        star(svg, 46, 18, 1.8, "#CC142B");
      }
    }
    return;
  }
  if (spec === "CA") {
    rect(svg, 0, 0, 16, 40, "#FF0000");
    rect(svg, 16, 0, 28, 40, "#FFFFFF");
    rect(svg, 44, 0, 16, 40, "#FF0000");
    node("path", {
      d: "M30 8 L33 16 L40 16 L34 21 L36 30 L30 25 L24 30 L26 21 L20 16 L27 16 Z",
      fill: "#FF0000",
    }, svg);
    return;
  }
  if (spec === "BR") {
    rect(svg, 0, 0, 60, 40, "#009B3A");
    node("polygon", { points: "30,4 54,20 30,36 6,20", fill: "#FEDD00" }, svg);
    node("circle", { cx: 30, cy: 20, r: 8, fill: "#002776" }, svg);
    return;
  }
  if (spec === "CN") {
    rect(svg, 0, 0, 60, 40, "#DE2910");
    star(svg, 12, 10, 5, "#FFDE00");
    return;
  }
  if (spec === "IN") {
    paintBands(svg, "H|#FF9933|#FFFFFF|#138808", false);
    node("circle", { cx: 30, cy: 20, r: 5, fill: "none", stroke: "#000080", "stroke-width": 1.4 }, svg);
    return;
  }
  if (spec === "PK") {
    rect(svg, 0, 0, 60, 40, "#01411C");
    rect(svg, 0, 0, 15, 40, "#FFFFFF");
    node("circle", { cx: 34, cy: 20, r: 8, fill: "#FFFFFF" }, svg);
    node("circle", { cx: 37, cy: 18, r: 6.5, fill: "#01411C" }, svg);
    star(svg, 42, 16, 3, "#FFFFFF");
    return;
  }
  if (spec === "TR") {
    rect(svg, 0, 0, 60, 40, "#E30A17");
    node("circle", { cx: 26, cy: 20, r: 9, fill: "#FFFFFF" }, svg);
    node("circle", { cx: 29, cy: 20, r: 7, fill: "#E30A17" }, svg);
    star(svg, 36, 20, 4, "#FFFFFF");
    return;
  }
  if (spec === "IL") {
    rect(svg, 0, 0, 60, 40, "#FFFFFF");
    rect(svg, 0, 6, 60, 6, "#0038B8");
    rect(svg, 0, 28, 60, 6, "#0038B8");
    node("polygon", { points: "30,12 36,22 24,22", fill: "none", stroke: "#0038B8", "stroke-width": 1.4 }, svg);
    node("polygon", { points: "30,24 36,14 24,14", fill: "none", stroke: "#0038B8", "stroke-width": 1.4 }, svg);
    return;
  }
  if (spec === "GR") {
    for (let i = 0; i < 9; i += 1) rect(svg, 0, (40 / 9) * i, 60, 40 / 9, i % 2 ? "#FFFFFF" : "#0D5EAF");
    rect(svg, 0, 0, 22, (40 / 9) * 5, "#0D5EAF");
    rect(svg, 9, 0, 4, (40 / 9) * 5, "#FFFFFF");
    rect(svg, 0, (40 / 9) * 2, 22, 4, "#FFFFFF");
    return;
  }
  if (spec === "ES" || spec === "CE") {
    paintBands(svg, "H|#AA151B|#F1BF00|#AA151B", false);
    return;
  }
  if (spec === "ENG") {
    rect(svg, 0, 0, 60, 40, "#FFFFFF");
    rect(svg, 25, 0, 10, 40, "#CE1124");
    rect(svg, 0, 15, 60, 10, "#CE1124");
    return;
  }
  if (spec === "SCO") {
    rect(svg, 0, 0, 60, 40, "#005EB8");
    node("line", { x1: 0, y1: 0, x2: 60, y2: 40, stroke: "#FFFFFF", "stroke-width": 8 }, svg);
    node("line", { x1: 60, y1: 0, x2: 0, y2: 40, stroke: "#FFFFFF", "stroke-width": 8 }, svg);
    return;
  }
  if (spec === "NIR") {
    rect(svg, 0, 0, 60, 40, "#FFFFFF");
    node("line", { x1: 0, y1: 0, x2: 60, y2: 40, stroke: "#C8102E", "stroke-width": 7 }, svg);
    node("line", { x1: 60, y1: 0, x2: 0, y2: 40, stroke: "#C8102E", "stroke-width": 7 }, svg);
    return;
  }
  if (spec === "WALES") {
    rect(svg, 0, 0, 60, 20, "#FFFFFF");
    rect(svg, 0, 20, 60, 20, "#00AB39");
    node("path", { d: "M8 28 C16 18 22 16 30 22 C26 14 34 12 40 18 C34 20 32 26 28 28 Z", fill: "#C8102E" }, svg);
    return;
  }
  if (spec === "IOM") {
    rect(svg, 0, 0, 60, 40, "#CE1126");
    node("circle", { cx: 30, cy: 20, r: 4, fill: "#FFFFFF" }, svg);
    node("circle", { cx: 22, cy: 16, r: 3, fill: "#FFFFFF" }, svg);
    node("circle", { cx: 38, cy: 16, r: 3, fill: "#FFFFFF" }, svg);
    node("circle", { cx: 30, cy: 28, r: 3, fill: "#FFFFFF" }, svg);
    return;
  }
  if (spec === "JEY") {
    rect(svg, 0, 0, 60, 40, "#FFFFFF");
    node("line", { x1: 0, y1: 0, x2: 60, y2: 40, stroke: "#CE1124", "stroke-width": 8 }, svg);
    node("line", { x1: 60, y1: 0, x2: 0, y2: 40, stroke: "#CE1124", "stroke-width": 8 }, svg);
    return;
  }
  if (spec === "GGY") {
    rect(svg, 0, 0, 60, 40, "#FFFFFF");
    rect(svg, 26, 0, 8, 40, "#CE1124");
    rect(svg, 0, 16, 60, 8, "#CE1124");
    rect(svg, 27, 4, 6, 32, "#F9DD16");
    rect(svg, 8, 17, 44, 6, "#F9DD16");
    return;
  }
  if (spec === "KR") {
    rect(svg, 0, 0, 60, 40, "#FFFFFF");
    node("path", { d: "M30 12 A8 8 0 0 1 30 28 A4 4 0 0 1 30 20 A4 4 0 0 0 30 12", fill: "#CD2E3A" }, svg);
    node("path", { d: "M30 12 A8 8 0 0 0 30 28 A4 4 0 0 0 30 20 A4 4 0 0 1 30 12", fill: "#0047A0" }, svg);
    return;
  }
  if (spec === "ZA") {
    rect(svg, 0, 0, 60, 20, "#DE3831");
    rect(svg, 0, 20, 60, 20, "#002395");
    node("polygon", { points: "0,4 26,20 0,36", fill: "#000000" }, svg);
    node("polygon", { points: "0,0 32,20 0,40 8,40 40,20 8,0", fill: "#FFB612" }, svg);
    node("polygon", { points: "8,0 36,20 8,40 14,40 42,20 14,0", fill: "#007A4D" }, svg);
    return;
  }
  rect(svg, 0, 0, 60, 40, "#667085");
}

function paintUnion(svg, x, y, w, h) {
  const g = node("g", { transform: `translate(${x} ${y}) scale(${w / 60} ${h / 40})` }, svg);
  rect(g, 0, 0, 60, 40, "#012169");
  node("line", { x1: 0, y1: 0, x2: 60, y2: 40, stroke: "#FFFFFF", "stroke-width": 10 }, g);
  node("line", { x1: 60, y1: 0, x2: 0, y2: 40, stroke: "#FFFFFF", "stroke-width": 10 }, g);
  node("line", { x1: 0, y1: 0, x2: 60, y2: 40, stroke: "#C8102E", "stroke-width": 4 }, g);
  node("line", { x1: 60, y1: 0, x2: 0, y2: 40, stroke: "#C8102E", "stroke-width": 4 }, g);
  rect(g, 24, 0, 12, 40, "#FFFFFF");
  rect(g, 0, 14, 60, 12, "#FFFFFF");
  rect(g, 26, 0, 8, 40, "#C8102E");
  rect(g, 0, 16, 60, 8, "#C8102E");
}

export function flagSvg(spec) {
  const svg = node("svg", { viewBox: "0 0 60 40", "aria-hidden": "true" });
  svg.classList.add("flag");
  paint(svg, spec);
  return svg;
}
