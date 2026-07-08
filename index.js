const express= require("express");
const path= require("path");
const fs= require("fs");
const sass= require("sass");
const sharp = require("sharp");
const pg = require("pg");

app= express();
app.set("view engine", "ejs")

obGlobal={
    obErori:null,
    obImagini:null,
    folderScss: path.join(__dirname,"resurse/scss"),
    folderCss: path.join(__dirname,"resurse/css"),
    folderBackup: path.join(__dirname,"backup"),
}

console.log("Folder index.js", __dirname);
console.log("Folder curent (de lucru)", process.cwd());
console.log("Cale fisier", __filename);

client = new pg.Client ({
    database: "baza",
    user:"kira",
    password:"kira",
    host: "localhost",
    port: 5432
})

client.connect()

client.query("select * from prajituri where id>3", function(err, rez){
    if(err){
        console.log("Eroare", err)
    }
    else{
        console.log(rez)
    }
})

let vect_foldere=[ "temp", "logs", "backup", "fisiere_uploadate" ]
for (let folder of vect_foldere){
    let caleFolder=path.join(__dirname, folder);
    if (!fs.existsSync(caleFolder)) {
        fs.mkdirSync(path.join(caleFolder), {recursive:true});   
    }
}

function initErori(){
    let continut = fs.readFileSync(path.join(__dirname,"resurse/json/erori.json")).toString("utf-8");
    let erori=obGlobal.obErori=JSON.parse(continut)
    let err_default=erori.eroare_default
    err_default.imagine=path.join(erori.cale_baza, err_default.imagine)
    for (let eroare of erori.info_erori){
        eroare.imagine=path.join("/",erori.cale_baza, eroare.imagine)
    }

}
initErori()

function afisareEroare(res, identificator, titlu, text, imagine){
    let eroare=obGlobal.obErori.info_erori.find((elem)=>
        elem.identificator==identificator
    );
    let errDefault=obGlobal.obErori.eroare_default;
    if(eroare?.status){
        res.status(eroare.identificator)
    }
    res.render("pagini/eroare",{
        imagine: imagine|| eroare?.imagine|| errDefault.imagine,
        titlu: titlu || eroare?.titlu || errDefault.titlu,
        text: text || eroare?.text || errDefault.text,
    });
}

app.get("/eroare", function(req, res){
   afisareEroare(res, 404, " Titlu!!!")
});



app.use("/resurse", express.static(path.join(__dirname, "resurse")));  
app.use("/dist", express.static(path.join(__dirname, "/node_modules/bootstrap/dist")));   

app.get("/favicon.ico", function(req, res){
    res.sendFile(path.join(__dirname,"resurse/imagini/favicon/favicon.ico"))
});

app.get(["/", "/index", "/home"], function(req, res){
    res.render("pagini/index",{
        ip:req.ip,
        imagini:obtineImaginiFiltrate()
    });
});

app.get("/despre", function(req, res){
    
    res.render("pagini/despre");
});

// Modifică funcția existentă initImagini
function initImagini(){
    var continut = fs.readFileSync(path.join(__dirname,"resurse/json/galerie.json")).toString("utf-8");
    obGlobal.obImagini = JSON.parse(continut);
}
initImagini();

// Adaugă această funcție nouă care procesează galeria dinamic la cererea clientului
function obtineImaginiFiltrate() {
    let vImagini = obGlobal.obImagini.imagini;
    let caleGalerie = obGlobal.obImagini.cale_galerie;

    // --- OBSERVATIE CERINȚĂ: Schimbă aici valoarea orei pentru a testa comportamentul ---
    let acum = new Date();
      // <--- DECOMENTEAZĂ AICI PENTRU A SIMULA O ANUMITĂ ORĂ
    
    let minuteCurente = acum.getHours() * 60 + acum.getMinutes();

    // 1. Filtrare după intervalul orar (suportă și intervale peste miezul nopții)
    let imaginiFiltrate = vImagini.filter(imag => {
        let [start, end] = imag.timp.split("-");
        let [hStart, mStart] = start.split(":").map(Number);
        let [hEnd, mEnd] = end.split(":").map(Number);

        let minStart = hStart * 60 + mStart;
        let minEnd = hEnd * 60 + mEnd;

        if (minEnd < minStart) { // ex: 20:00 - 03:00
            return minuteCurente >= minStart || minuteCurente <= minEnd;
        }
        return minuteCurente >= minStart && minuteCurente <= minEnd;
    });

    // 2. Trunchiere la maximum 10 imagini conform cerinței
    imaginiFiltrate = imaginiFiltrate.slice(0, 10);

    // 3. Generare automată imagini medii și mici folosind sharp
    let caleAbs = path.join(__dirname, caleGalerie);
    let caleAbsMediu = path.join(caleAbs, "mediu");
    let caleAbsMic = path.join(caleAbs, "mic");

    if (!fs.existsSync(caleAbsMediu)) fs.mkdirSync(caleAbsMediu, { recursive: true });
    if (!fs.existsSync(caleAbsMic)) fs.mkdirSync(caleAbsMic, { recursive: true });

    for (let imag of imaginiFiltrate) {
        let [numeFis, ext] = imag.cale_imagine.split(".");
        let caleFisAbs = path.join(caleAbs, imag.cale_imagine);

        let caleFisMediuAbs = path.join(caleAbsMediu, numeFis + ".webp");
        let caleFisMicAbs = path.join(caleAbsMic, numeFis + ".webp");

        // Generare dimensiune ecran mediu (350px lățime)
        if (!fs.existsSync(caleFisMediuAbs) && fs.existsSync(caleFisAbs)) {
            sharp(caleFisAbs).resize(350).toFile(caleFisMediuAbs).catch(err => console.error(err));
        }
        // Generare dimensiune ecran mic (200px lățime)
        if (!fs.existsSync(caleFisMicAbs) && fs.existsSync(caleFisAbs)) {
            sharp(caleFisAbs).resize(200).toFile(caleFisMicAbs).catch(err => console.error(err));
        }

        // Atașăm proprietățile dinamice necesare în EJS
        // Atașăm proprietățile dinamice necesare în EJS corectate
        imag.fisier_original = path.join("/", caleGalerie, imag.cale_imagine).replace(/\\/g, "/");
        imag.fisier_mediu = path.join("/", caleGalerie, "mediu", numeFis + ".webp").replace(/\\/g, "/");
        imag.fisier_mic = path.join("/", caleGalerie, "mic", numeFis + ".webp").replace(/\\/g, "/");
    }

    return imaginiFiltrate;
}

// Modifică ruta pentru pagina principală (/) ca să transmită imaginile filtrate


// Creează o rută nouă pentru pagina dedicată galeriei (/galerie)
app.get("/galerie", function(req, res){
    res.render("pagini/galerie", {
        imagini: obtineImaginiFiltrate()
    });
});


function compileazaScss(caleScss, caleCss){
    if(!caleCss){

        let numeFisExt=path.basename(caleScss); 
        let numeFis=numeFisExt.split(".")[0]   
        caleCss=numeFis+".css"; 
    }
    
    if (!path.isAbsolute(caleScss))
        caleScss=path.join(obGlobal.folderScss,caleScss )
    if (!path.isAbsolute(caleCss))
        caleCss=path.join(obGlobal.folderCss,caleCss )
    
    let caleBackup=path.join(obGlobal.folderBackup, "resurse/css");
    if (!fs.existsSync(caleBackup)) {
        fs.mkdirSync(caleBackup,{recursive:true})
    }
    
    

    let numeFisCss=path.basename(caleCss);
    if (fs.existsSync(caleCss)){
        fs.copyFileSync(caleCss, path.join(obGlobal.folderBackup, "resurse/css",numeFisCss ))
    }
    rez=sass.compile(caleScss, {"sourceMap":true});
    fs.writeFileSync(caleCss,rez.css)
    
}



vFisiere=fs.readdirSync(obGlobal.folderScss);
for( let numeFis of vFisiere ){
    if (path.extname(numeFis)==".scss"){
        compileazaScss(numeFis);
    }
}


fs.watch(obGlobal.folderScss, function(eveniment, numeFis){
    if (eveniment=="change" || eveniment=="rename"){
        let caleCompleta=path.join(obGlobal.folderScss, numeFis);
        if (fs.existsSync(caleCompleta)){
            compileazaScss(caleCompleta);
        }
    }
})

app.get("/*pagina", function(req, res){
    console.log("Cale pagina", req.url);
    if (req.url.startsWith("/resurse") && path.extname(req.url)){
        afisareEroare(res,403);
        return;
    }
    if (path.extname(req.url)==".ejs"){
        afisareEroare(res,400);
        return;
    }
    try{
        res.render("pagini"+req.url, function(err, rezRandare){
            if (err){
                if (err.message.includes("Failed to lookup view")){
                    afisareEroare(res,404)
                }
                else{
                    afisareEroare(res);
                }
            }
            else{
                res.send(rezRandare);
                console.log("Rezultat randare", rezRandare);
            }
        });
    }
    catch(err){
        if (err.message.includes("Cannot find module")){
            afisareEroare(res,404)
        }
        else{
            afisareEroare(res);
        }
    }
});


app.listen(8080);
console.log("Serverul a pornit!");