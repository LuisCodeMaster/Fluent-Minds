function enviarWhatsApp(){

    let nome = document.querySelector("input[type=text]").value;

    let email = document.querySelector("input[type=email]").value;

    let mensagem = document.querySelector("textarea").value;


    let texto = 
    `Olá, meu nome é ${nome}.
    
Meu email é ${email}.

Tenho interesse nas aulas de inglês.

Mensagem:
${mensagem}`;


    let numero = "5561992103874";


    let link = 
    "https://wa.me/" + numero +
    "?text=" + encodeURIComponent(texto);


    window.open(link, "_blank");

}
function agendarAula(){

    let data = document.querySelector('input[type="date"]').value;

    let horario = document.querySelector('select').value;


    let mensagem = 
    `Olá! Quero agendar uma aula experimental da Fluent Minds.%0A%0A
    Data: ${data}%0A
    Horário: ${horario}`;


    window.open(
    "https://wa.me/5561992103874?text=" + mensagem
    );

}