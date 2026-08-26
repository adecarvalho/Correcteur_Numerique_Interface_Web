class SerialManager {
	constructor() {
		this.port = null;
		this.reader = null;
		this.writer = null;
		this.keepReading = false;
		this.readableStreamClosed = null;
	}

	/**
	 * Demande à l'utilisateur de choisir un port et ouvre la connexion.
	 * @param {number|string} baudRate - La vitesse de transmission choisie (ex: 115200)
	 * @returns {Promise<boolean>} Renvoie true si la connexion réussit
	 */
	async connect(baudRate) {
		try {
			// 1. Demande l'accès au port (requiert impérativement un geste utilisateur en amont)
			this.port = await navigator.serial.requestPort();

			// 2. Ouverture du port avec le baudRate spécifié (converti en entier base 10)
			await this.port.open({ baudRate: parseInt(baudRate, 10) });
			console.log(`Port série connecté avec succès à ${baudRate} bauds.`);
			return true;
		} catch (error) {
			console.error('Erreur lors de la connexion série :', error);
			throw error;
		}
	}

	/**
	 * Démarre la boucle de lecture asynchrone des données entrantes.
	 * Écoute en continu le flux jusqu'à ce que keepReading passe à false.
	 * @param {Function} onDataCallback - Fonction callback appelée à chaque réception de texte.
	 */
	async startReading(onDataCallback) {
		if (!this.port || !this.port.readable) return;

		this.keepReading = true;

		// Utilisation d'un TextDecoderStream pour transformer dynamiquement les octets bruts en texte UTF-8
		// Configuration initiale unique à l'extérieur de la boucle pour éviter de re-verrouiller le flux
		const textDecoder = new TextDecoderStream();
		this.readableStreamClosed = this.port.readable.pipeTo(textDecoder.writable);
		this.reader = textDecoder.readable.getReader();

		try {
			while (this.keepReading) {
				const { value, done } = await this.reader.read();
				if (done) {
					break; // Le lecteur a été annulé proprement de l'extérieur
				}
				if (value && onDataCallback) {
					onDataCallback(value); // Transmission de la chaîne lue à l'interface
				}
			}
		} catch (error) {
			console.error('Erreur durant la lecture des données :', error);
			alert('Erreur durant la lecture des données :' + error);
		} finally {
			// Libération obligatoire du verrou du flux de lecture avant la fermeture du port
			this.reader.releaseLock();
			this.reader = null;
			await this.readableStreamClosed.catch(() => {}); // Capture et ignore l'erreur de fermeture attendue
		}
	}

	/**
	 * Envoie une chaîne de caractères (texte) sur le port série.
	 * @param {string} data - Le texte à envoyer
	 */
	async write(data) {
		if (!this.port || !this.port.writable) {
			console.warn("Impossible d'écrire : le port n'est pas prêt ou déconnecté.");
			alert("Impossible d'écrire : le port n'est pas prêt ou déconnecté.");
			return;
		}

		// 1. On encode le texte en octets bruts (Uint8Array) sans créer de flux complexe
		const encoder = new TextEncoder();
		const bytes = encoder.encode(data);

		// 2. On récupère un verrou temporaire (writer) directement sur le port d'écriture
		this.writer = this.port.writable.getWriter();

		try {
			// 3. On écrit directement le tableau d'octets
			await this.writer.write(bytes);
		} catch (error) {
			console.error("Erreur durant l'écriture des données :", error);
			alert("Erreur durant l'écriture des données :" + error);
		} finally {
			// 4. Libération immédiate du verrou pour rendre le port disponible au prochain envoi
			this.writer.releaseLock();
			this.writer = null;
		}
	}

	/**
	 * Ferme proprement la connexion en cours et libère tous les verrous actifs.
	 */
	async disconnect() {
		this.keepReading = false;

		// Annulation du lecteur en cours s'il existe pour débloquer la boucle startReading
		if (this.reader) {
			try {
				await this.reader.cancel();
			} catch (err) {
				console.error("Erreur lors de l'annulation du reader :", err);
				alert("Erreur lors de l'annulation du reader :" + error);
			}
		}

		if (this.port) {
			try {
				await this.port.close();
				console.log('Port série déconnecté proprement.');
			} catch (error) {
				console.error('Erreur lors de la fermeture du port série :', error);
			} finally {
				this.port = null;
			}
		}
	}
}
//*************************** */
// App
//*************************** */
class App {
	constructor() {
		this.serial = new SerialManager();

		this.params = {
			rangeP: 1,
			rangeI: 1,
			scaleP: 1,
			scaleI: 1,
		};

		this.datas = {
			action: 'correction',
			element: 'P',
			gainP: 1,
			gainI: 1,
			valTe: 500,
		};

		//SerialPort
		this.btnConnect = document.getElementById('btn-connect');
		this.btnDisconnect = document.getElementById('btn-disconnect');
		this.selectBaud = document.getElementById('select-baud');
		this.btnTest = document.getElementById('btn-test');

		//terminal
		this.terminal = document.getElementById('terminal');

		this.btnTerminalClear = document.getElementById('btn-clear');
		this.editStatus = document.getElementById('port-status');

		//correcteurs
		this.rangeGainProp = document.getElementById('theGainP');
		this.rangeGainIntg = document.getElementById('theGainI');

		this.radioScaleP = document.querySelectorAll("input[name='theScaleP']");
		this.radioScaleI = document.querySelectorAll("input[name='theScaleI']");
		this.radioTypeC = document.querySelectorAll("input[name='theTypeC']");

		this.editGainP = document.getElementById('theEditGainP');
		this.editGainI = document.getElementById('theEditGainI');

		this.editTe = document.getElementById('theEditTe');

		this.btnValidation = document.getElementById('theBtnValidation');

		// Liaison immédiate des événements
		this._initEvents();

		this.toggleUI(false);
	}

	_validationReglageProp(status) {
		if (status) {
			this.rangeGainProp.value = '1';
			this.editGainP.value = '1';
			this.rangeGainProp.disabled = false;
			this.radioScaleP.forEach((radio) => {
				radio.disabled = false;
			});
		} else {
			this.rangeGainProp.disabled = true;
			this.radioScaleP.forEach((radio) => {
				radio.disabled = true;
			});
		}
	}

	_validationReglageIntg(status) {
		if (status) {
			this.rangeGainIntg.value = '1';
			this.editGainI.value = '1';
			this.rangeGainIntg.disabled = false;
			this.radioScaleI.forEach((radio) => {
				radio.disabled = false;
			});
		} else {
			this.rangeGainIntg.disabled = true;
			this.radioScaleI.forEach((radio) => {
				radio.disabled = true;
			});
		}
	}

	/**
	 * Initialisation des écouteurs d'événements de l'interface.
	 */
	_initEvents() {
		//
		this.btnConnect.addEventListener('click', () => this.handleConnect());

		this.btnDisconnect.addEventListener('click', () => this.handleDisconnect());

		this.btnTest.addEventListener('click', () => this.handleTest());

		this.btnTerminalClear.addEventListener('click', () => {
			this.terminal.value = '';
		});

		this.btnValidation.addEventListener('click', () => this.handleSend());

		//radio scale Prop
		this.radioScaleP.forEach((radio) => {
			radio.addEventListener('change', (evt) => {
				const txt = radio.value;
				this.params.scaleP = parseFloat(txt);
				this._calculGainP();
			});
		});

		//radio scale Intg
		this.radioScaleI.forEach((radio) => {
			radio.addEventListener('change', (evt) => {
				const txt = radio.value;
				this.params.scaleI = parseFloat(txt);
				this._calculGainI();
			});
		});

		//radio type Correction
		this.radioTypeC.forEach((radio) => {
			radio.addEventListener('change', (evt) => {
				const txt = radio.value;
				switch (txt) {
					case 'P':
						this.logToTerminal('Choix: Correcteur Prop \n');
						this.datas.element = 'P';
						this._validationReglageProp(true);
						this._validationReglageIntg(false);
						break;
					//
					case 'I':
						this.logToTerminal('Choix: Correcteur Intg \n');
						this.datas.element = 'I';
						this._validationReglageProp(false);
						this._validationReglageIntg(true);
						break;
					//
					case 'PI':
						this.logToTerminal('Choix: Correcteur Prop et Intg \n');
						this.datas.element = 'PI';
						this._validationReglageProp(true);
						this._validationReglageIntg(true);
						break;

					default:
						this.datas.element = 'NONE';
						break;
				}
			});
		});

		this.rangeGainProp.addEventListener('change', (evt) => {
			const txt = evt.target.value;
			this.params.rangeP = parseFloat(txt);
			this._calculGainP();
		});

		this.rangeGainIntg.addEventListener('change', (evt) => {
			const txt = evt.target.value;
			this.params.rangeI = parseFloat(txt);
			this._calculGainI();
		});
	}

	_calculGainP() {
		const val = (this.params.rangeP * this.params.scaleP).toFixed(3);
		this.editGainP.value = val.toString();
	}

	_calculGainI() {
		const val = (this.params.rangeI * this.params.scaleI).toFixed(3);
		this.editGainI.value = val.toString();
	}

	/**
	 * Gère l'action de clic sur le bouton de connexion.
	 */
	async handleConnect() {
		try {
			// Récupération de la vitesse actuellement sélectionnée dans le menu déroulant
			const selectedBaud = this.selectBaud.value;

			// Tentative de connexion via le gestionnaire
			const connected = await this.serial.connect(selectedBaud);

			if (connected) {
				this.toggleUI(true); // Active et désactive les bons boutons

				this.editStatus.style.color = 'green';
				this.editStatus.textContent = `SerialPort is Connected at ${selectedBaud} bauds`;

				// Lancement immédiat de l'écoute du port (mode non bloquant / asynchrone)
				this.serial.startReading((txt) => {
					this.handleSerialPortReading(txt);
				});
			}
		} catch (err) {
			this.editStatus.style.color = 'red';
			this.editStatus.textContent = 'Error SerialPort Connect';
		}
	}

	/**
	 * Gestion du json recu
	 * @param {string} txt
	 */
	handleSerialPortReading(txt) {
		// Affichage brut dans le terminal
		this.logToTerminal(txt);
	}

	/**
	 * Gère l'action de clic sur le bouton de déconnexion.
	 */
	async handleDisconnect() {
		try {
			await this.serial.disconnect();
			this.toggleUI(false); // Restaure l'état initial des boutons

			this.editStatus.style.color = 'green';
			this.editStatus.textContent = `SerialPort is Disconnected`;
		} catch (error) {
			console.error(error);
			this.editStatus.style.color = 'red';
			this.editStatus.textContent = 'Error SerialPort';
		}
	}

	//
	async handleSend() {
		try {
			this.datas.action = 'correction';

			const val = parseFloat(this.editTe.value);

			if (Number.isNaN(val)) {
				alert('Error Te Value !');
				return;
			} else {
				this.datas.valTe = val;
			}

			const gp = parseFloat(this.editGainP.value);
			this.datas.gainP = gp;

			const gi = parseFloat(this.editGainI.value);
			this.datas.gainI = gi;

			const txt = JSON.stringify(this.datas);
			this.logToTerminal(txt + '\n');

			await this.serial.write(txt);
			//
		} catch (error) {
			alert(error);
			console.log(error);
		}
	}

	//
	async handleTest() {
		try {
			this.datas.action = 'test';
			this.datas.valTe = 500000;

			const txt = JSON.stringify(this.datas);
			this.logToTerminal(txt + '\n');

			await this.serial.write(txt);
		} catch (error) {
			alert(error);
			console.log(error);
		}
	}

	/**
	 * Ajoute du texte dans la zone d'affichage et force le défilement vers le bas.
	 * @param {string} text - Contenu textuel à afficher
	 */
	logToTerminal(text) {
		this.terminal.value += text;
		this.terminal.scrollTop = this.terminal.scrollHeight; // Scroll automatique (autoscroll)
	}

	/**
	 * Active ou désactive les éléments d'interface selon l'état de la connexion série.
	 * @param {boolean} isConnected - Vrai si l'application est actuellement connectée à un port
	 */
	toggleUI(isConnected) {
		this.btnConnect.disabled = isConnected;
		this.btnDisconnect.disabled = !isConnected;

		// Verrouille le choix de la vitesse pendant la session pour éviter les désynchronisations
		this.selectBaud.disabled = isConnected;

		//
		this.radioTypeC[2].checked = 'checked';
		this.radioScaleI.disabled = true;

		//
		this._validationReglageProp(true);
		this._validationReglageIntg(false);

		this.btnValidation.disabled = !isConnected;
	}
}
//
//********************************* */
// Point d'entrée de l'application : exécution dès que le DOM est totalement chargé
window.addEventListener('DOMContentLoaded', () => {
	window.app = new App();
});
//******************************* */
//end

