document.addEventListener('DOMContentLoaded', () => {
    let elementoInspeccionado = null;
    let listaElementosLLM = [];
    let listaWidgets = [];
    let elementIdCounter = 0;
    let inspectorActivo = true;
    let dragModeActivo = false;
    let mostrarCodigoActivo = true;
    let elementoCopiado = null;
    let estilosCopiados = null;
    
    const mainContentWrapper = document.getElementById('main-content-wrapper');
    const panelCodigo = document.getElementById('panel-codigo');
    const contenidoCodigo = document.getElementById('contenido-codigo');
    const cerrarPanelCodigoBtn = document.getElementById('cerrar-panel-codigo');
    const panelTreeview = document.getElementById('panel-treeview');
    const treeViewRoot = document.getElementById('tree-view-root');
    const panelLLM = document.getElementById('panel-llm');
    const cerrarPanelLLMBtn = document.getElementById('cerrar-panel-llm');
    const llmItemList = document.getElementById('llm-item-list');
    const instruccionInput = document.getElementById('instruccion-llm');
    const enviarBtn = document.getElementById('enviar-llm');
    const limpiarListaBtn = document.getElementById('limpiar-lista-llm');
    
    const panelWidgets = document.getElementById('panel-widgets');
    const widgetItemList = document.getElementById('widget-item-list');

    const resizerBox = document.getElementById('resizer-box');
    let isResizing = false;
    let currentHandle = null;
    let originalRect = {};
    let originalMouse = {};
    
    let historyStack = [];
    let redoStack = [];
    const HISTORY_LIMIT = 20;
    let sectionCollapseStates = {};

    const saveWidgetsToLocalStorage = () => {
        try {
            localStorage.setItem('editorLiveWidgets', JSON.stringify(listaWidgets));
        } catch (e) {
            console.error("Error saving widgets to localStorage", e);
        }
    };

    const loadWidgetsFromLocalStorage = () => {
        try {
            const storedWidgets = localStorage.getItem('editorLiveWidgets');
            if (storedWidgets) {
                const parsed = JSON.parse(storedWidgets);
                if (Array.isArray(parsed)) {
                    listaWidgets = parsed;
                }
            }
        } catch (e) {
            console.error("Error loading widgets from localStorage", e);
            listaWidgets = [];
        }
    };
    
    const showFeedback = (message, color = '#10b981', targetElement = elementoInspeccionado) => {
        if (!targetElement && document.body) targetElement = document.body;
        if (!targetElement) return;

        const rect = targetElement.getBoundingClientRect();
        
        const feedback = document.createElement('div');
        feedback.textContent = message;
        Object.assign(feedback.style, {
            position: 'fixed',
            top: `${rect.top - 30}px`,
            left: `${rect.left + rect.width / 2}px`,
            transform: 'translateX(-50%) translateY(10px)',
            backgroundColor: color,
            color: 'white',
            padding: '4px 10px',
            borderRadius: '12px',
            fontSize: '12px',
            fontWeight: 'bold',
            zIndex: '10001',
            opacity: '0',
            transition: 'opacity 0.2s ease-in-out, transform 0.2s ease-in-out'
        });
        
        if (targetElement === document.body) {
           Object.assign(feedback.style, { top: '20px', left: '50%' });
        }

        document.body.appendChild(feedback);
        
        setTimeout(() => {
            feedback.style.opacity = '1';
            feedback.style.transform = 'translateX(-50%) translateY(0)';
        }, 10);

        setTimeout(() => {
            feedback.style.opacity = '0';
            feedback.style.transform = 'translateX(-50%) translateY(-10px)';
            setTimeout(() => feedback.remove(), 200);
        }, 1500);
    };

    const parseColor = (colorStr) => {
        if (!colorStr || colorStr === 'none' || colorStr === 'transparent') {
            return { r: 0, g: 0, b: 0, a: 0 };
        }
        const div = document.createElement('div');
        div.style.color = colorStr;
        document.body.appendChild(div);
        const computedColor = window.getComputedStyle(div).color;
        document.body.removeChild(div);

        const match = computedColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d\.]+))?\)/);
        if (match) {
            return {
                r: parseInt(match[1]),
                g: parseInt(match[2]),
                b: parseInt(match[3]),
                a: match[4] !== undefined ? parseFloat(match[4]) : 1,
            };
        }
        return { r: 0, g: 0, b: 0, a: 1 };
    };

    const rgbaToCss = (rgba) => `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${rgba.a})`;
    
    const rgbaToHex = (rgba) => {
        const toHex = (c) => ('0' + c.toString(16)).slice(-2);
        return `#${toHex(rgba.r)}${toHex(rgba.g)}${toHex(rgba.b)}`;
    };

    const showVariablePickerPopup = (type, callback) => {
        const modal = document.getElementById('variable-link-modal');
        const titleEl = document.getElementById('variable-link-modal-title');
        const listContainer = document.getElementById('variable-link-list');
        const closeModalBtn = document.getElementById('close-variable-link-modal');
        
        titleEl.textContent = `Vincular Variable de ${type}`;
        listContainer.innerHTML = ''; 

        const relevantVars = globalVariables.filter(v => v.type === type || (Array.isArray(type) && type.includes(v.type)));

        if (relevantVars.length > 0) {
            relevantVars.forEach(v => {
                const varName = `--${v.name.replace(/^-+/, '')}`;

                const item = document.createElement('button');
                item.className = 'w-full text-left p-2 rounded-md hover:bg-gray-100 flex items-center gap-3';
                
                if (v.type === 'Color') {
                    const swatch = document.createElement('span');
                    swatch.className = 'w-5 h-5 rounded-md border flex-shrink-0';
                    swatch.style.backgroundColor = v.value;
                    item.appendChild(swatch);
                }

                const nameSpan = document.createElement('span');
                nameSpan.textContent = varName;
                nameSpan.className = 'font-mono text-sm';
                item.appendChild(nameSpan);

                if (['Texto', 'Medida', 'Número', 'Porcentaje', 'Grados', 'Rango', 'Decimal'].includes(v.type)) {
                    const valuePreview = document.createElement('span');
                    valuePreview.className = 'text-xs text-gray-500 italic ml-auto truncate';
                    let previewValue = v.type === 'Texto' ? `"${v.value}"` : v.value;
                    if (v.unit) previewValue += v.unit;
                    valuePreview.textContent = previewValue;
                    item.appendChild(valuePreview);
                }
                
                listContainer.appendChild(item);

                item.onclick = () => {
                    callback(`var(${varName})`);
                    closeModal();
                };
            });
        } else {
            const typeStr = Array.isArray(type) ? type.join(' o ') : type;
            listContainer.innerHTML = `<p class="text-gray-500 italic text-sm">No hay variables de tipo "${typeStr}" definidas.</p>`;
        }
        
        const closeModal = () => {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        };

        modal.classList.remove('hidden');
        modal.classList.add('flex');

        closeModalBtn.onclick = closeModal;
        modal.onclick = (e) => {
            if (e.target === modal) {
                closeModal();
            }
        };
    };
    
    const createLinkedColorControl = (parent, label, options) => {
        const { el, initialValue, linkedVar, onUpdate, extraClasses: optClasses = '', layout: optLayout = 'horizontal', labelWidth: optLabelWidth = 'w-20' } = options;

        const container = document.createElement('div');
        container.className = `flex items-center ${optClasses}`;
        if (optLayout === 'vertical') {
            container.className = `flex flex-col items-start ${optClasses}`;
        }

        if (label) {
            const labelEl = document.createElement('label');
            labelEl.className = `text-xs text-gray-500 ${optLabelWidth} text-left flex-shrink-0`;
            if(optLayout === 'vertical') labelEl.className = 'text-xs text-gray-500 mb-1';
            labelEl.textContent = label + ':';
            container.appendChild(labelEl);
        }

        const controlWrapper = document.createElement('div');
        controlWrapper.className = 'flex items-center w-full';

        const colorPicker = Object.assign(document.createElement('input'), { type: 'color', className: 'w-6 h-6 p-0 border-none cursor-pointer flex-shrink-0' });
        
        const valueContainer = document.createElement('div');
        valueContainer.className = 'flex-grow min-w-0 flex items-center';

        const alphaSlider = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 100, className: 'w-full' });
        const linkStatus = document.createElement('span');
        linkStatus.className = 'text-xs font-mono text-indigo-600 truncate hidden w-full text-center bg-gray-100 p-1 rounded';
        
        valueContainer.append(alphaSlider, linkStatus);

        const linkButton = document.createElement('button');
        linkButton.title = "Vincular a variable global";
        linkButton.className = "p-1 rounded hover:bg-gray-200 flex-shrink-0";
        linkButton.innerHTML = `<svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"></path></svg>`;
        
        controlWrapper.append(colorPicker, valueContainer, linkButton);
        container.appendChild(controlWrapper);

        const handleInternalUpdate = () => {
            const hex = colorPicker.value, alpha = alphaSlider.value / 100;
            const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
            handleUpdate(`rgba(${r}, ${g}, ${b}, ${alpha})`);
        };

        const handleUpdate = (newValue) => {
            if (onUpdate) onUpdate(newValue);
            else if (el && options.property) el.style[options.property] = newValue;
            saveState();
        };
        
        colorPicker.oninput = handleInternalUpdate;
        alphaSlider.oninput = handleInternalUpdate;

        const updateUIForLink = (currentVar = linkedVar) => {
            const isLinked = currentVar && currentVar.includes('var(');
            if (isLinked) {
                const varNameOnly = currentVar.replace(/var\((--.*?)\)/, '$1').trim();
                const computedColor = window.getComputedStyle(document.documentElement).getPropertyValue(varNameOnly).trim();
                
                linkStatus.textContent = currentVar;
                linkStatus.classList.remove('hidden');
                alphaSlider.classList.add('hidden');
                
                if (computedColor) {
                    const parsed = parseColor(computedColor);
                    colorPicker.value = rgbaToHex(parsed);
                }
                
                colorPicker.disabled = true;
                colorPicker.style.cursor = 'not-allowed';
                linkButton.querySelector('svg').classList.add('text-indigo-600');
            } else {
                linkStatus.textContent = '';
                linkStatus.classList.add('hidden');
                alphaSlider.classList.remove('hidden');
                
                colorPicker.disabled = false;
                colorPicker.style.cursor = 'pointer';
                linkButton.querySelector('svg').classList.remove('text-indigo-600');
                
                const parsed = parseColor(initialValue);
                colorPicker.value = rgbaToHex(parsed);
                alphaSlider.value = Math.round(parsed.a * 100);
            }
        };

        linkButton.onclick = () => {
            const currentLinkedVar = onUpdate ? linkedVar : el.style[options.property];
            const isLinked = currentLinkedVar && currentLinkedVar.includes('var(');

            if (isLinked) {
                const varName = currentLinkedVar.replace(/var\((--.*?)\)/, '$1').trim();
                const computedColor = window.getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
                
                handleUpdate(computedColor);
                if(onUpdate) options.linkedVar = computedColor;
                updateUIForLink(computedColor);
            } else {
                showVariablePickerPopup('Color', (varString) => {
                    handleUpdate(varString);
                    if(onUpdate) options.linkedVar = varString;
                    updateUIForLink(varString);
                });
            }
        };

        updateUIForLink(linkedVar);
        parent.appendChild(container);
    };

    const saveState = () => {
        redoStack = [];
        const currentState = mainContentWrapper.innerHTML;
        if (historyStack.length > 0 && historyStack[historyStack.length - 1] === currentState) {
            return;
        }
        historyStack.push(currentState);
        if (historyStack.length > HISTORY_LIMIT) {
            historyStack.shift();
        }
    };

    const reiniciarTodo = () => {
        reiniciarInspeccionSimple();
        limpiarListaLLM();
        inicializarArbol();
    };

    const undo = () => {
        if (historyStack.length <= 1) return;
        redoStack.push(historyStack.pop());
        mainContentWrapper.innerHTML = historyStack[historyStack.length - 1];
        reiniciarTodo();
    };

    const redo = () => {
        if (redoStack.length === 0) return;
        const stateToRestore = redoStack.pop();
        historyStack.push(stateToRestore);
        mainContentWrapper.innerHTML = stateToRestore;
        reiniciarTodo();
    };

    const makeDraggable = (panel, header) => {
        if (!panel || !header) return;
        let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
        header.onmousedown = e => {
            if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT' || e.target.closest('label')) return;
            e.preventDefault();
            pos3 = e.clientX;
            pos4 = e.clientY;
            document.onmouseup = () => { document.onmouseup = null; document.onmousemove = null; };
            document.onmousemove = ev => {
                ev.preventDefault();
                pos1 = pos3 - ev.clientX;
                pos2 = pos4 - ev.clientY;
                pos3 = ev.clientX;
                pos4 = ev.clientY;
                panel.style.top = `${panel.offsetTop - pos2}px`;
                panel.style.left = `${panel.offsetLeft - pos1}px`;
            };
        };
    };
    
    const mostrarResizer = (element) => {
        if (!element) return;
        const rect = element.getBoundingClientRect();
        resizerBox.style.left = `${rect.left}px`;
        resizerBox.style.top = `${rect.top}px`;
        resizerBox.style.width = `${rect.width}px`;
        resizerBox.style.height = `${rect.height}px`;
        resizerBox.style.transform = window.getComputedStyle(element).transform;
        resizerBox.style.display = 'block';
        resizerBox.style.opacity = '1';
    };

    const ocultarResizer = () => {
        resizerBox.style.opacity = '0';
        setTimeout(() => {
            if (resizerBox.style.opacity === '0') {
                resizerBox.style.display = 'none';
            }
        }, 150);
    };
    
    const iniciarRedimension = (e) => {
        e.preventDefault();
        isResizing = true;
        currentHandle = e.target;
        originalRect = elementoInspeccionado.getBoundingClientRect();
        originalMouse = { x: e.clientX, y: e.clientY };
        document.addEventListener('mousemove', redimensionar);
        document.addEventListener('mouseup', detenerRedimension);
    };

    const redimensionar = (e) => {
        if (!isResizing) return;
        const dx = e.clientX - originalMouse.x;
        const dy = e.clientY - originalMouse.y;
        let newWidth = originalRect.width;
        let newHeight = originalRect.height;

        if (currentHandle.classList.contains('right-center') || currentHandle.classList.contains('top-right') || currentHandle.classList.contains('bottom-right')) {
            newWidth = originalRect.width + dx;
        }
        if (currentHandle.classList.contains('bottom-center') || currentHandle.classList.contains('bottom-left') || currentHandle.classList.contains('bottom-right')) {
            newHeight = originalRect.height + dy;
        }
        
        if (newWidth > 10) elementoInspeccionado.style.width = `${newWidth}px`;
        if (newHeight > 10) elementoInspeccionado.style.height = `${newHeight}px`;
        
        mostrarResizer(elementoInspeccionado);
    };

    const detenerRedimension = () => {
        isResizing = false;
        document.removeEventListener('mousemove', redimensionar);
        document.removeEventListener('mouseup', detenerRedimension);
        mostrarCodigoEnPanel(elementoInspeccionado);
        saveState();
    };

    resizerBox.querySelectorAll('.resizer-handle').forEach(handle => {
        handle.addEventListener('mousedown', iniciarRedimension);
    });

    const buildDomTree = (element, parentTreeNode) => {
        const ignoredNodes = ['SCRIPT', 'STYLE', '#comment'];
        if (ignoredNodes.includes(element.nodeName) || element.closest('.floating-panel')) return;

        const li = document.createElement('li');
        li.draggable = true;
        if (!element.dataset.inspectorId) {
            element.dataset.inspectorId = `inspector-id-${elementIdCounter++}`;
        }
        li.dataset.inspectorId = element.dataset.inspectorId;

        const nodeContent = document.createElement('div');
        nodeContent.className = 'tree-node';

        const hasChildren = Array.from(element.children).some(child => !['SCRIPT', 'STYLE'].includes(child.nodeName) && !child.closest('.floating-panel'));
        if (hasChildren) {
            const toggle = document.createElement('span');
            toggle.className = 'toggle expanded';
            nodeContent.appendChild(toggle);
        }
        const nodeName = document.createElement('span');
        nodeName.textContent = `<${element.tagName.toLowerCase()}>`;
        nodeContent.appendChild(nodeName);

        if (element.dataset.label) {
            const labelSpan = document.createElement('span');
            labelSpan.textContent = `${element.dataset.label}`;
            labelSpan.className = 'tree-label';
            nodeContent.appendChild(labelSpan);
        }


        li.appendChild(nodeContent);
        parentTreeNode.appendChild(li);

        if (hasChildren) {
            const ul = document.createElement('ul');
            li.appendChild(ul);
            for (const child of element.children) {
                buildDomTree(child, ul);
            }
        }
    };
    
    const inicializarArbol = () => {
        treeViewRoot.innerHTML = '';
        elementIdCounter = 0;
        buildDomTree(mainContentWrapper, treeViewRoot);
    };

    const highlightTreeNode = (targetElement) => {
        treeViewRoot.querySelector('.tree-node.seleccionado')?.classList.remove('seleccionado');
        if (!targetElement?.dataset.inspectorId) return;

        const nodeToSelect = treeViewRoot.querySelector(`li[data-inspector-id="${targetElement.dataset.inspectorId}"] > .tree-node`);
        if (nodeToSelect) {
            nodeToSelect.classList.add('seleccionado');
            let current = nodeToSelect.parentElement;
            while (current && current !== treeViewRoot) {
                if (current.tagName === 'UL' && current.classList.contains('collapsed')) {
                    current.classList.remove('collapsed');
                    current.previousElementSibling.querySelector('.toggle')?.classList.replace('collapsed', 'expanded');
                }
                current = current.parentElement;
            }
            nodeToSelect.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    };
    
    const actualizarHighlightsArbolLLM = () => {
        treeViewRoot.querySelectorAll('.tree-node.llm-seleccionado').forEach(n => n.classList.remove('llm-seleccionado'));
        listaElementosLLM.forEach(item => {
            const node = treeViewRoot.querySelector(`li[data-inspector-id="${item.element.dataset.inspectorId}"] > .tree-node`);
            node?.classList.add('llm-seleccionado');
        });
    };

    treeViewRoot.addEventListener('click', e => {
        const target = e.target;
        const nodeDiv = target.closest('.tree-node');
        
        if (target.classList.contains('toggle')){
            e.stopPropagation();
            const sublist = target.closest('li').querySelector('ul');
            if (sublist) {
                sublist.classList.toggle('collapsed');
                target.classList.toggle('expanded');
                target.classList.toggle('collapsed');
            }
            return;
        }

        if (!nodeDiv) return;
        const li = nodeDiv.parentElement;
        const inspectorId = li.dataset.inspectorId;
        if (inspectorId && inspectorActivo) {
            const targetElement = document.querySelector(`[data-inspector-id="${inspectorId}"]`);
            targetElement?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, ctrlKey: e.ctrlKey }));
        }
    });

    const reiniciarInspeccionSimple = () => {
        elementoInspeccionado?.classList.remove('elemento-inspeccion-seleccionado');
        elementoInspeccionado = null;
        panelCodigo.classList.add('hidden');
        highlightTreeNode(null);
        ocultarResizer();
    };

    const limpiarListaLLM = () => {
        listaElementosLLM.forEach(item => item.element.classList.remove('elemento-lista-llm'));
        listaElementosLLM = [];
        actualizarPanelLLM();
        actualizarHighlightsArbolLLM();
        panelLLM.classList.add('hidden');
    };

    const inspectorClickHandler = e => {
        if (!!e.target.closest('.floating-panel') || !!e.target.closest('#resizer-box') || !!e.target.closest('#variable-link-modal') || !!e.target.closest('#import-widget-modal')) return;

        e.preventDefault();
        e.stopPropagation();
        const elementoClicado = e.target;

        if (e.ctrlKey) {
            if (elementoInspeccionado && !listaElementosLLM.some(item => item.element === elementoInspeccionado)) {
                elementoInspeccionado.classList.add('elemento-lista-llm');
                listaElementosLLM.push({ element: elementoInspeccionado, isPrimary: false });
            }
            reiniciarInspeccionSimple();
            const existingItemIndex = listaElementosLLM.findIndex(item => item.element === elementoClicado);
            if (existingItemIndex > -1) {
                elementoClicado.classList.remove('elemento-lista-llm');
                listaElementosLLM.splice(existingItemIndex, 1);
            } else {
                elementoClicado.classList.add('elemento-lista-llm');
                listaElementosLLM.push({ element: elementoClicado, isPrimary: false });
            }
            actualizarPanelLLM();
            actualizarHighlightsArbolLLM();
            if(listaElementosLLM.length > 0) panelLLM.classList.remove('hidden');
            else panelLLM.classList.add('hidden');
        } else {
            limpiarListaLLM();
            reiniciarInspeccionSimple();
            elementoInspeccionado = elementoClicado;
            elementoInspeccionado.classList.add('elemento-inspeccion-seleccionado');
            mostrarCodigoEnPanel(elementoInspeccionado);
            highlightTreeNode(elementoInspeccionado);
            mostrarResizer(elementoInspeccionado);
        }
    };
    
    const generarSelector = el => {
        let selector = el.tagName.toLowerCase();
        if (el.id) selector += `#${el.id}`;
        if (el.className && typeof el.className === 'string') {
            selector += `.${el.className.split(' ').filter(c=>c).join('.')}`;
        }
        return selector;
    };

    const actualizarPanelLLM = () => {
        const codeContainer = document.getElementById('llm-items-code');
        const variablesContainer = document.getElementById('llm-variables-view-content');
        llmItemList.innerHTML = '';
        codeContainer.innerHTML = '';
        variablesContainer.innerHTML = '';
        
        if (listaElementosLLM.length === 0) {
            llmItemList.innerHTML = '<li class="text-gray-400 italic">Usa Ctrl+Clic para añadir...</li>';
            codeContainer.textContent = 'Ningún elemento seleccionado.';
            variablesContainer.innerHTML = '<p class="text-xs text-gray-400 italic">Ningún elemento seleccionado.</p>';
        } else {
            let allCode = '';
            listaElementosLLM.forEach((item, index) => {
                const el = item.element;
                const li = document.createElement('li');
                li.className = 'p-1 rounded flex justify-between items-center';
                if (item.isPrimary) li.classList.add('llm-item-primary');
                const text = document.createElement('span');
                text.textContent = `${index + 1}: ${generarSelector(el)}`;
                const star = document.createElement('button');
                star.className = 'primary-toggle';
                star.innerHTML = item.isPrimary ? '★' : '☆';
                star.title = "Marcar como principal";
                if (item.isPrimary) star.classList.add('is-primary');
                star.onclick = e => { e.stopPropagation(); item.isPrimary = !item.isPrimary; actualizarPanelLLM(); };
                li.appendChild(text);
                li.appendChild(star);
                llmItemList.appendChild(li);
                allCode += `<!-- Elemento ${index + 1} ${item.isPrimary ? '(Principal)' : ''} -->\n`;
                allCode += el.outerHTML + '\n\n';
                const group = document.createElement('div');
                group.className = 'p-1 border-b border-gray-200';
                const title = document.createElement('p');
                title.className = 'text-xs font-bold text-gray-700 ';
                title.textContent = `Elemento ${index + 1}: <${el.tagName.toLowerCase()}>`;
                group.appendChild(title);
                populateVariablesForElement(group, el);
                variablesContainer.appendChild(group);
            });
            codeContainer.innerHTML = allCode.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
        }
    };
    
    const createLinkedNumericInput = (parent, options) => {
        const { el, label, unit: optUnit = '', varType: optVarType = ['Medida', 'Número', 'Porcentaje', 'Grados', 'Rango', 'Decimal'], min, max, step,
                        initialValue, linkedVar: initialLinkedVar, onUpdate,
                        labelWidth = 'w-20', layout = 'horizontal', extraClasses = '' } = options;

        const container = document.createElement('div');
        const isVertical = layout === 'vertical';
        container.className = (isVertical ? '' : 'flex items-center  ') + ` ${extraClasses}`;
        
        if (label) {
            const labelEl = document.createElement('label');
            labelEl.className = `text-xs text-gray-500 ${isVertical ? 'block mb-1' : `${labelWidth} text-left flex-shrink-0`}`;
            labelEl.textContent = label + ':';
            container.appendChild(labelEl);
        }

        const valueContainer = document.createElement('div');
        valueContainer.className = 'flex-grow min-w-0 flex items-center ';
        
        const inputEl = document.createElement('input');
        inputEl.type = 'number';
        if(min !== undefined) inputEl.min = min;
        if(max !== undefined) inputEl.max = max;
        if(step !== undefined) inputEl.step = step;
        inputEl.className = 'w-full text-xs p-1 border rounded bg-white';
        
        const linkStatus = document.createElement('span');
        linkStatus.className = 'text-xs font-mono text-indigo-600 truncate hidden w-full text-center bg-gray-100 p-1 rounded';
        
        valueContainer.append(inputEl, linkStatus);
        
        const linkButton = document.createElement('button');
        linkButton.title = "Vincular a variable global";
        linkButton.className = "p-1 rounded hover:bg-gray-200 flex-shrink-0";
        linkButton.innerHTML = `<svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"></path></svg>`;
        
        if (isVertical) {
            const wrapper = document.createElement('div');
            wrapper.className = 'flex items-center w-full';
            wrapper.appendChild(valueContainer);
            wrapper.appendChild(linkButton);
            container.appendChild(wrapper);
        } else {
            container.appendChild(valueContainer);
            valueContainer.appendChild(linkButton);
        }
        
        let currentLinkedVar = initialLinkedVar;

        const handleUpdate = (newValue) => {
            if (onUpdate) onUpdate(newValue);
            else if(el && options.property) el.style[options.property] = newValue;
            saveState();
        };

        const updateUIForLink = (currentVar) => {
            const isLinked = currentVar && typeof currentVar === 'string' && currentVar.includes('var(');
            if (isLinked) {
                linkStatus.textContent = currentVar;
                linkStatus.classList.remove('hidden');
                inputEl.classList.add('hidden');
                linkButton.querySelector('svg').classList.add('text-indigo-600');
            } else {
                linkStatus.textContent = '';
                linkStatus.classList.add('hidden');
                inputEl.classList.remove('hidden');
                linkButton.querySelector('svg').classList.remove('text-indigo-600');
                inputEl.value = parseFloat(initialValue) || 0;
            }
        };

        linkButton.onclick = () => {
            const isLinked = currentLinkedVar && typeof currentLinkedVar === 'string' && currentLinkedVar.includes('var(');
            if (isLinked) {
                // FIX: Get the computed value directly from the root element's styles for reliability.
                const varName = currentLinkedVar.replace(/var\((--.*?)\)/, '$1').trim();
                const computedValue = window.getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
                
                currentLinkedVar = computedValue;
                handleUpdate(computedValue);
                updateUIForLink(computedValue);
            } else {
                showVariablePickerPopup(optVarType, (varString) => {
                    currentLinkedVar = varString;
                    handleUpdate(varString);
                    updateUIForLink(varString);
                });
            }
        };

        inputEl.oninput = () => {
            handleUpdate(inputEl.value + optUnit);
            if(options.property && (options.property === 'width' || options.property === 'height' || options.property.toLowerCase().includes('padding') || options.property.toLowerCase().includes('margin'))) {
                mostrarResizer(el);
            }
        };

        updateUIForLink(currentLinkedVar);

        parent.appendChild(container);
        return container;
    };
    
    const createSelectControl = (parent, label, options, initialValue, onUpdate, extraClasses = '') => {
        const group = document.createElement('div');
        group.className = `flex items-center justify-between ${extraClasses}`;
        const labelEl = document.createElement('label');
        labelEl.className = 'text-xs text-gray-500 w-1/3';
        labelEl.textContent = label + ':';
        group.appendChild(labelEl);

        const selectEl = document.createElement('select');
        selectEl.className = 'text-xs p-1 border rounded bg-white w-2/3';
        options.forEach(opt => {
            const option = document.createElement('option');
            option.value = typeof opt === 'string' ? opt : opt.value;
            option.textContent = typeof opt === 'string' ? opt : opt.label;
            selectEl.appendChild(option);
        });
        selectEl.value = initialValue;
        selectEl.onchange = e => onUpdate(e.target.value);
        group.appendChild(selectEl);
        parent.appendChild(group);
        return group;
    };

    const createGroupWithTitle = (parent, titleText, startCollapsed = false) => {
        const key = titleText;
        const mainContainer = document.createElement('div');
        mainContainer.className = 'p-1 bg-gray-50 rounded mt-2 border border-gray-200/80';

        const titleButton = document.createElement('button');
        titleButton.className = 'w-full text-left text-xs font-bold text-gray-700 p-1 flex justify-between items-center hover:bg-gray-200/50 rounded-t-sm';
        
        const titleSpan = document.createElement('span');
        titleSpan.textContent = titleText;
        
        const toggleIcon = document.createElement('span');
        toggleIcon.className = 'toggle-icon transform text-gray-500';
        toggleIcon.innerHTML = `<svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clip-rule="evenodd"></path></svg>`;

        titleButton.appendChild(titleSpan);
        titleButton.appendChild(toggleIcon);
        
        const contentContainer = document.createElement('div');
        contentContainer.className = 'p-2 border-t border-gray-200';

        const toggle = () => {
            const isNowCollapsed = contentContainer.classList.toggle('hidden');
            toggleIcon.classList.toggle('-rotate-90', isNowCollapsed);
            sectionCollapseStates[key] = isNowCollapsed;
        };
        
        titleButton.onclick = toggle;
        
        if (sectionCollapseStates[key] === undefined) {
            sectionCollapseStates[key] = startCollapsed;
        }
        
        if (sectionCollapseStates[key]) {
            contentContainer.classList.add('hidden');
            toggleIcon.classList.add('-rotate-90');
        }
        
        mainContainer.appendChild(titleButton);
        mainContainer.appendChild(contentContainer);
        parent.appendChild(mainContainer);

        return contentContainer;
    };

    const populateVariablesForElement = (parent, el) => {
        const container = parent; // Use parent directly
        const computedStyle = window.getComputedStyle(el);
        
        createLabelControl(container, el);
        
        let directTextNode = Array.from(el.childNodes).find(node => node.nodeType === Node.TEXT_NODE && node.nodeValue.trim());
        if (directTextNode) {
            createRichTextControls(container, el, directTextNode);
        }
        
         if (el.tagName === 'A' && el.hasAttribute('href')) {
            const linkGroup = document.createElement('div');
            linkGroup.className = 'flex items-center  ';
            const label = Object.assign(document.createElement('label'), {textContent: 'Enlace (href):', className: 'text-xs text-gray-500 w-20 text-left flex-shrink-0'});
            const input = Object.assign(document.createElement('input'), {type:'text', value: el.getAttribute('href'), className: 'w-full text-xs p-1 border rounded'});
            input.oninput = () => { el.setAttribute('href', input.value); saveState(); };
            linkGroup.append(label, input);
            container.appendChild(linkGroup);
         }
         if (el.tagName === 'IMG' && el.hasAttribute('src')) {
            const srcGroup = document.createElement('div');
            srcGroup.className = 'flex items-center  ';
            const label = Object.assign(document.createElement('label'), {textContent: 'Imagen (src):', className: 'text-xs text-gray-500 w-20 text-left flex-shrink-0'});
            const input = Object.assign(document.createElement('input'), {type:'text', value: el.getAttribute('src'), className: 'w-full text-xs p-1 border rounded'});
            input.oninput = () => { el.setAttribute('src', input.value); saveState(); };
            srcGroup.append(label, input);
            container.appendChild(srcGroup);
         }
        
        createBackgroundControls(container, el);
        createBorderControls(container, el);
        createLayoutControls(container, el);
        createPositioningControls(container, el);
        createPaddingControls(container, el);
        createMarginControls(container, el);
        createDimensionControls(container, el);
        createTransformControls(container, el);
        
        const effectsContainer = createGroupWithTitle(container, 'Efectos', true);
        let isInitializingFilters = true;
        let filterUpdateTimeout;

        const scheduleFilterUpdateAndSave = () => {
            if (isInitializingFilters) return;

            clearTimeout(filterUpdateTimeout);
            
            const dropShadowContainer = effectsContainer.querySelector('.drop-shadow-controls');
            const cssFiltersContainer = effectsContainer.querySelector('.css-filter-controls');

            const dropShadowsValue = dropShadowContainer?.dataset.filterValue || '';
            const cssFiltersValue = cssFiltersContainer?.dataset.filterValue || '';

            const finalFilter = [dropShadowsValue, cssFiltersValue].filter(Boolean).join(' ');
            el.style.filter = finalFilter || 'none';

            filterUpdateTimeout = setTimeout(saveState, 300);
        };

        createOuterBoxShadowControls(effectsContainer, el);
        createInnerShadowControls(effectsContainer, el);
        createDropShadowControls(effectsContainer, el, scheduleFilterUpdateAndSave);
        createCssFilterControls(effectsContainer, el, scheduleFilterUpdateAndSave);

        isInitializingFilters = false;
    };
    
    const createPositioningControls = (parent, el) => {
        const contentContainer = createGroupWithTitle(parent, 'Posicionamiento y Visualización', true);
        const computedStyle = window.getComputedStyle(el);

        createSelectControl(contentContainer, 'Position', ['static', 'relative', 'absolute', 'fixed', 'sticky'], computedStyle.position, v => {
            el.style.position = v;
            saveState();
            mostrarCodigoEnPanel(el);
        });

        if (computedStyle.position !== 'static') {
             createLinkedNumericInput(contentContainer, {
                el, label: 'Z-index', property: 'zIndex', unit: '', varType: 'Número',
                initialValue: computedStyle.zIndex, linkedVar: el.style.zIndex
             });
        }

        const overflowContainer = document.createElement('div');
        overflowContainer.className = 'space-y-2 mt-2';
        const overflowOptions = ['visible', 'hidden', 'scroll', 'auto'];

        ['X', 'Y'].forEach(axis => {
            const group = document.createElement('div');
            group.className = 'flex items-center space-x-2';
            const label = Object.assign(document.createElement('label'), { textContent: `Overflow ${axis}:`, className: 'text-xs text-gray-500 w-20 flex-shrink-0' });
            const select = Object.assign(document.createElement('select'), { className: 'w-full text-xs p-1 border rounded' });
            overflowOptions.forEach(opt => select.add(new Option(opt, opt)));
            select.value = computedStyle[`overflow${axis}`];
            select.onchange = () => { el.style[`overflow${axis}`] = select.value; saveState(); };
            group.append(label, select);
            overflowContainer.appendChild(group);
        });
        contentContainer.appendChild(overflowContainer);

        createSelectControl(contentContainer, 'Visibility', ['visible', 'hidden', 'collapse'], computedStyle.visibility, v => {
            el.style.visibility = v;
            saveState();
        });

        const cursorOptions = ['auto', 'default', 'pointer', 'wait', 'text', 'move', 'help', 'not-allowed', 'crosshair', 'grab', 'grabbing', 'zoom-in', 'zoom-out'];
        const initialCursor = computedStyle.cursor;
        createSelectControl(contentContainer, 'Cursor', cursorOptions, initialCursor, v => {
            el.style.cursor = v;
            saveState();
        });
        
        createSelectControl(contentContainer, 'Pointer Events', ['auto', 'none'], computedStyle.pointerEvents, v => {
            el.style.pointerEvents = v;
            saveState();
        });
    };

    const createLabelControl = (parent, el) => {
        const container = document.createElement('div');
        container.className = 'p-2 bg-gray-50 rounded border border-gray-200/80';
        const computedStyle = window.getComputedStyle(el);

        const labelEl = document.createElement('label');
        labelEl.textContent = 'Etiqueta:';
        labelEl.className = 'text-xs font-bold text-gray-700';
        
        const inputEl = document.createElement('input');
        inputEl.type = 'text';
        inputEl.placeholder = 'Ej: Botón Principal';
        inputEl.className = 'w-full text-xs p-1 border rounded bg-white mt-1';
        inputEl.value = el.dataset.label || '';

        const updateLabel = () => {
            const value = inputEl.value.trim();
            if (value) {
                el.dataset.label = value;
            } else {
                delete el.dataset.label;
            }
            saveState();
            inicializarArbol(); 
            highlightTreeNode(el);
            showFeedback('Etiqueta guardada', '#8b5cf6');
        };

        inputEl.addEventListener('change', updateLabel);
        inputEl.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                inputEl.blur();
            }
        });

        container.appendChild(labelEl);
        container.appendChild(inputEl);
        
        createLinkedNumericInput(container, {
            el, label: 'Opacidad', property: 'opacity', unit: '', varType: ['Rango', 'Decimal'], min: 0, max: 1, step: 0.01,
            initialValue: computedStyle.opacity, linkedVar: el.style.opacity,
            labelWidth: 'w-20',
            extraClasses: 'mt-2'
        });

        parent.insertBefore(container, parent.firstChild);
    };

    const createRichTextControls = (parent, el, textNode) => {
        const container = document.createElement('div');
        const computedStyle = window.getComputedStyle(el);
        container.className = 'p-2 bg-gray-50 rounded border border-gray-200/80 mt-2';
        
        const textGroup = document.createElement('div');
        const textLabel = document.createElement('label');
        textLabel.textContent = 'Texto:';
        textLabel.className = 'text-xs text-gray-500';

        const inputContainer = document.createElement('div');
        inputContainer.className = 'flex items-center  mt-1';
        
        const textInput = document.createElement('textarea');
        textInput.value = textNode.nodeValue.trim();
        textInput.className = 'w-full text-xs p-1 border rounded bg-white';
        textInput.rows = 2;
        
        const linkButton = document.createElement('button');
        linkButton.title = "Vincular a variable de texto global";
        linkButton.className = "p-1 rounded hover:bg-gray-200 flex-shrink-0";
        linkButton.innerHTML = `<svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"></path></svg>`;
        
        inputContainer.append(textInput, linkButton);

        const updateUIForLink = (variableName = '') => {
            if (variableName) {
                textInput.value = `var(${variableName})`;
                textInput.disabled = true;
                textInput.style.cursor = 'not-allowed';
                linkButton.querySelector('svg').classList.add('text-indigo-600');
            } else {
                textInput.value = textNode.nodeValue.trim();
                textInput.disabled = false;
                textInput.style.cursor = 'text';
                linkButton.querySelector('svg').classList.remove('text-indigo-600');
            }
        };

        textInput.oninput = () => { 
            if (!el.dataset.textVariable) {
                textNode.nodeValue = textInput.value; 
                saveState();
            }
        };

        linkButton.onclick = () => {
            if (el.dataset.textVariable) {
                // Unlink
                const currentVal = window.getComputedStyle(document.documentElement).getPropertyValue(el.dataset.textVariable);
                delete el.dataset.textVariable;
                textNode.nodeValue = currentVal.trim().replace(/"/g, '');
                updateUIForLink('');
                applyGlobalVariables();
                saveState();
            } else {
                // Link
                showVariablePickerPopup('Texto', (varString) => {
                    const varName = varString.replace(/var\((--.*?)\)/, '$1').trim();
                    el.dataset.textVariable = varName;
                    updateUIForLink(varName);
                    applyGlobalVariables();
                    saveState();
                });
            }
        };
        
        textGroup.appendChild(textLabel);
        textGroup.appendChild(inputContainer);
        container.appendChild(textGroup);
        
        createLinkedColorControl(container, 'Color', {
            el, property: 'color', 
            initialValue: computedStyle.color, linkedVar: el.style.color,
            extraClasses: 'mt-2'
        });


        if (el.dataset.textVariable) {
            updateUIForLink(el.dataset.textVariable);
        }

        const fontGroup = document.createElement('div');
        fontGroup.className = 'flex items-center  mt-2';

        createLinkedNumericInput(fontGroup, {
            el, label: 'Tamaño', property: 'fontSize', unit: 'px',
            initialValue: computedStyle.fontSize, linkedVar: el.style.fontSize
        });
        
        const familySelect = document.createElement('select');
        familySelect.className = 'flex-grow text-xs p-1 border rounded';
        ['Arial', 'Verdana', 'Georgia', 'Times New Roman', 'Courier New', 'sans-serif'].forEach(font => {
            const option = document.createElement('option');
            option.value = font;
            option.textContent = font;
            familySelect.appendChild(option);
        });
        familySelect.value = window.getComputedStyle(el).fontFamily.split(',')[0].replace(/"/g, '').trim();
        familySelect.onchange = e => { el.style.fontFamily = e.target.value; saveState(); };
        fontGroup.appendChild(familySelect);
        container.appendChild(fontGroup);

        const styleGroup = document.createElement('div');
        styleGroup.className = 'flex items-center  mt-2 var-input-group';
        ['fontWeight', 'fontStyle', 'textDecoration'].forEach(style => {
            const btn = document.createElement('button');
            const styleValue = style === 'fontWeight' ? 'bold' : (style === 'fontStyle' ? 'italic' : 'underline');
            btn.textContent = styleValue[0].toUpperCase();
            btn.className = 'px-2 py-1 text-xs border rounded';
            if (style === 'fontWeight') btn.classList.add('font-bold');
            if (style === 'fontStyle') btn.classList.add('italic');
            if (style === 'textDecoration') btn.classList.add('underline');

            const isActive = () => {
                const computed = window.getComputedStyle(el);
                if (style === 'fontWeight') {
                    const weight = computed.fontWeight;
                    return weight === 'bold' || parseInt(weight) >= 700;
                }
                if (style === 'fontStyle') {
                    return computed.fontStyle === 'italic';
                }
                if (style === 'textDecoration') {
                    return computed.textDecoration.includes('underline');
                }
                return false;
            };

            if (isActive()) {
                btn.classList.add('active');
            }

            btn.onclick = () => {
                const currentlyActive = isActive();
                if (style === 'fontWeight') {
                    el.style.fontWeight = currentlyActive ? 'normal' : 'bold';
                } else if (style === 'fontStyle') {
                    el.style.fontStyle = currentlyActive ? 'normal' : 'italic';
                } else if (style === 'textDecoration') {
                    el.style.textDecoration = currentlyActive ? 'none' : 'underline';
                }
                btn.classList.toggle('active', !currentlyActive);
                saveState();
            };
            styleGroup.appendChild(btn);
        });
        
        const alignGroup = document.createElement('div');
        alignGroup.className = 'flex items-center  ml-auto';
        ['left', 'center', 'right', 'justify'].forEach(align => {
            const alignBtn = document.createElement('button');
            alignBtn.textContent = align[0].toUpperCase();
            alignBtn.className = 'px-2 py-1 text-xs border rounded';
            
            const computedAlign = window.getComputedStyle(el).textAlign;
            let isBtnActive = computedAlign === align;

            if (align === 'left' && computedAlign === 'start') isBtnActive = true;
            if (align === 'right' && computedAlign === 'end') isBtnActive = true;
            
            if (isBtnActive) {
                 alignBtn.classList.add('active');
            }

            alignBtn.onclick = () => {
                el.style.textAlign = align;
                alignGroup.querySelectorAll('button').forEach(b => b.classList.remove('active'));
                alignBtn.classList.add('active');
                saveState();
            };
            alignGroup.appendChild(alignBtn);
        });
        styleGroup.appendChild(alignGroup);
        
        const verticalAlignGroup = document.createElement('div');
        verticalAlignGroup.className = 'flex items-center  border-l pl-2 ml-2';
        
        const isTableElement = ['TD', 'TH', 'TR', 'TABLE'].includes(el.tagName);
        
        if (isTableElement) {
            ['top', 'middle', 'bottom'].forEach(align => {
                const btn = document.createElement('button');
                btn.textContent = align.charAt(0).toUpperCase();
                btn.title = `Alineación Vertical: ${align}`;
                btn.className = 'px-2 py-1 text-xs border rounded';
                
                const currentAlign = window.getComputedStyle(el).verticalAlign;
                if (currentAlign === align || 
                    (align === 'middle' && currentAlign === 'baseline')) {
                    btn.classList.add('active');
                }
                
                btn.onclick = () => {
                    el.style.verticalAlign = align;
                    verticalAlignGroup.querySelectorAll('button').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    saveState();
                };
                verticalAlignGroup.appendChild(btn);
            });
            styleGroup.appendChild(verticalAlignGroup);
        }

        container.appendChild(styleGroup);
        parent.appendChild(container);
        
        createAdvancedTypographyControls(parent, el);
    };

    const createAdvancedTypographyControls = (parent, el) => {
        const contentContainer = createGroupWithTitle(parent, 'Tipografía Avanzada', true);
        const computedStyle = window.getComputedStyle(el);

        const spacingGrid = document.createElement('div');
        spacingGrid.className = 'grid grid-cols-1 gap-y-2';
        
        const createVerticalNumInput = (labelText, options) => {
            const wrapper = document.createElement('div');
            const label = document.createElement('label');
            label.className = 'text-xs text-gray-500 block mb-1';
            label.textContent = labelText;
            wrapper.appendChild(label);
            createLinkedNumericInput(wrapper, { ...options, layout: 'vertical' });
            spacingGrid.appendChild(wrapper);
        };

        createVerticalNumInput('Altura de Línea:', { el, property: 'lineHeight', unit: '', step: 0.1, initialValue: computedStyle.lineHeight, linkedVar: el.style.lineHeight });
        createVerticalNumInput('Espaciado (Letra):', { el, property: 'letterSpacing', unit: 'px', step: 0.1, initialValue: computedStyle.letterSpacing, linkedVar: el.style.letterSpacing });
        createVerticalNumInput('Espaciado (Palabra):', { el, property: 'wordSpacing', unit: 'px', step: 0.1, initialValue: computedStyle.wordSpacing, linkedVar: el.style.wordSpacing });

        contentContainer.appendChild(spacingGrid);
        
        createSelectControl(contentContainer, 'Transformar Texto', ['none', 'capitalize', 'uppercase', 'lowercase'], computedStyle.textTransform, v => {
            el.style.textTransform = v;
            saveState();
        });

        const decorationContainer = createGroupWithTitle(contentContainer, 'Decoración de Texto', true);
        
        const decoGrid = document.createElement('div');
        decoGrid.className = 'flex flex-col space-y-2';

        const createDecoSelect = (label, prop, options) => {
            const group = document.createElement('div');
            const labelEl = document.createElement('label');
            labelEl.className = 'text-xs text-gray-500 block mb-1';
            labelEl.textContent = label;
            const select = document.createElement('select');
            select.className = 'w-full text-xs p-1 border rounded';
            options.forEach(opt => select.add(new Option(opt, opt)));
            select.value = computedStyle[prop].split(' ')[0];
            select.onchange = () => { el.style[prop] = select.value; saveState(); };
            group.append(labelEl, select);
            decoGrid.appendChild(group);
        };

        createDecoSelect('Línea:', 'textDecorationLine', ['none', 'underline', 'overline', 'line-through']);
        createDecoSelect('Estilo:', 'textDecorationStyle', ['solid', 'double', 'dotted', 'dashed', 'wavy']);
        
        createLinkedColorControl(decoGrid, 'Color', {
            el, property: 'textDecorationColor',
            initialValue: computedStyle.textDecorationColor,
            linkedVar: el.style.textDecorationColor,
            layout: 'vertical'
        });

        const thicknessWrapper = document.createElement('div');
        createLinkedNumericInput(thicknessWrapper, {
            el, property: 'textDecorationThickness', unit: 'px', label: 'Grosor (px)',
            initialValue: computedStyle.textDecorationThickness, linkedVar: el.style.textDecorationThickness,
            labelWidth: 'w-auto', layout: 'vertical'
        });
        decoGrid.appendChild(thicknessWrapper);

        decorationContainer.appendChild(decoGrid);
        
        createMultiTextShadowControls(contentContainer, el);
    };
    
    const createMultiTextShadowControls = (parent, el) => {
        const title = 'Sombra de Texto';
        const contentContainer = createGroupWithTitle(parent, title, true);
        let shadows = [];
        
        const addButton = document.createElement('button');
        addButton.textContent = '+ Añadir';
        addButton.className = 'bg-blue-100 text-blue-700 text-xs font-semibold py-1 px-2 rounded hover:bg-blue-200 mb-2';
        contentContainer.appendChild(addButton);

        const shadowListContainer = document.createElement('div');
        shadowListContainer.className = 'space-y-2';
        contentContainer.appendChild(shadowListContainer);

        const applyAllShadows = () => {
            const value = shadows.map(s => {
                const x = typeof s.offsetX === 'string' ? s.offsetX : `${s.offsetX}px`;
                const y = typeof s.offsetY === 'string' ? s.offsetY : `${s.offsetY}px`;
                const b = typeof s.blur === 'string' ? s.blur : `${s.blur}px`;
                return `${x} ${y} ${b} ${s.color}`;
            }).join(', ');
            el.style.textShadow = value || 'none';
            saveState();
        };

        const renderShadows = () => {
            shadowListContainer.innerHTML = '';
            shadows.forEach((shadow, index) => {
                const shadowUI = createSingleShadowUI(shadow, index);
                shadowListContainer.appendChild(shadowUI);
            });
            addButton.disabled = shadows.length >= 5;
            addButton.style.opacity = shadows.length >= 5 ? '0.5' : '1';
        };

        const createSingleShadowUI = (shadow, index) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'p-2 border rounded bg-white relative';

            const removeBtn = document.createElement('button');
            removeBtn.textContent = '×';
            removeBtn.className = 'absolute top-0 right-1 text-gray-400 hover:text-red-500 font-bold';
            removeBtn.onclick = () => {
                shadows.splice(index, 1);
                applyAllShadows();
                renderShadows();
            };
            wrapper.appendChild(removeBtn);

            const controlGrid = document.createElement('div');
            controlGrid.className = 'grid grid-cols-1 gap-x-2 gap-y-2 mb-2';
            
            const createInput = (prop, label) => {
                const value = shadow[prop];
                const isLinked = typeof value === 'string' && value.includes('var(');
                createLinkedNumericInput(controlGrid, {
                    label: `${label} (px)`,
                    unit: 'px',
                    initialValue: isLinked ? 0 : value,
                    linkedVar: isLinked ? value : null,
                    onUpdate: (newValue) => {
                        if (typeof newValue === 'string' && newValue.includes('var(')) {
                            shadow[prop] = newValue;
                        } else {
                            shadow[prop] = parseFloat(newValue) || 0;
                        }
                        applyAllShadows();
                    },
                    layout: 'vertical'
                });
            }

            createInput('offsetX', 'X');
            createInput('offsetY', 'Y');
            createInput('blur', 'Blur');
            
            wrapper.appendChild(controlGrid);

            createLinkedColorControl(wrapper, 'Color', {
                initialValue: shadow.color,
                linkedVar: typeof shadow.color === 'string' && shadow.color.includes('var(') ? shadow.color : null,
                onUpdate: (newColor) => {
                    shadow.color = newColor;
                    applyAllShadows();
                }
            });

            return wrapper;
        };

        addButton.onclick = () => {
            shadows.push({ offsetX: 1, offsetY: 1, blur: 2, color: 'rgba(0,0,0,0.5)' });
            applyAllShadows();
            renderShadows();
        };
        
        const sourceShadow = el.style.textShadow || window.getComputedStyle(el).textShadow;
        const existingShadows = (sourceShadow && sourceShadow !== 'none') ? sourceShadow.split(/,(?![^\(]*\))/): [];
        
        if (existingShadows.length > 0 && existingShadows[0] !== 'none') {
            shadows = existingShadows.map(s => {
                const cleanShadow = s.trim();
                let color = 'rgba(0,0,0,1)';
                let valuesStr = cleanShadow;

                // FIX: Find all potential matches and assume the last one is the color.
                const allMatches = [...cleanShadow.matchAll(/(rgba?\(.+?\)|hsla?\(.+?\)|#[\da-fA-F]{3,8}|\b[a-zA-Z]+\b|var\(--[^)]+\))/g)];

                if (allMatches.length > 0) {
                    const lastMatch = allMatches[allMatches.length - 1];
                    color = lastMatch[0];
                    valuesStr = cleanShadow.substring(0, lastMatch.index).trim();
                }
                
                const parts = valuesStr.split(/\s+/).filter(Boolean);
                const parsePart = (part) => (part && part.includes('var(')) ? part : (parseFloat(part) || 0);

                return { 
                    offsetX: parsePart(parts[0]), 
                    offsetY: parsePart(parts[1]), 
                    blur: parsePart(parts[2]), 
                    color: color 
                };
            });
        }
        
        renderShadows();
    };

    const createLayoutControls = (parent, el) => {
        const contentContainer = createGroupWithTitle(parent, 'Layout', false);
        const computedStyle = window.getComputedStyle(el);
        
        createSelectControl(contentContainer, 'Display', ['block', 'inline-block', 'flex', 'grid', 'inline-flex', 'none'], computedStyle.display, v => {
            el.style.display = v;
            saveState();
            mostrarCodigoEnPanel(el);
        });

        if (computedStyle.display.includes('flex')) {
            const flexContainerGroup = createGroupWithTitle(contentContainer, 'Flex Container', true);
            
            createSelectControl(flexContainerGroup, 'Direction', ['row', 'row-reverse', 'column', 'column-reverse'], computedStyle.flexDirection, v => { el.style.flexDirection = v; saveState(); });
            createSelectControl(flexContainerGroup, 'Justify Content', ['flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly'], computedStyle.justifyContent, v => { el.style.justifyContent = v; saveState(); });
            createSelectControl(flexContainerGroup, 'Align Items', ['flex-start', 'flex-end', 'center', 'baseline', 'stretch'], computedStyle.alignItems, v => { el.style.alignItems = v; saveState(); });
            createSelectControl(flexContainerGroup, 'Wrap', ['nowrap', 'wrap', 'wrap-reverse'], computedStyle.flexWrap, v => { el.style.flexWrap = v; saveState(); });

            const gapGroup = document.createElement('div');
            gapGroup.className = 'grid grid-cols-1 gap-x-4 mt-2';
            createLinkedNumericInput(gapGroup, { el, label: 'Gap', property: 'gap', unit: 'px', initialValue: computedStyle.gap, linkedVar: el.style.gap });
            flexContainerGroup.appendChild(gapGroup);
        }
        
        if (computedStyle.display.includes('grid')) {
            const gridContainerGroup = createGroupWithTitle(contentContainer, 'Grid Container', true);
            
            createGridTemplateControl(gridContainerGroup, 'Columnas', computedStyle.gridTemplateColumns, newValue => {
                el.style.gridTemplateColumns = newValue;
                saveState();
            });
             createGridTemplateControl(gridContainerGroup, 'Filas', computedStyle.gridTemplateRows, newValue => {
                el.style.gridTemplateRows = newValue;
                saveState();
            });

            const gapGroup = document.createElement('div');
            gapGroup.className = 'grid grid-cols-1 gap-x-4 mt-2';
            createLinkedNumericInput(gapGroup, { el, label: 'Col Gap', property: 'columnGap', unit: 'px', initialValue: computedStyle.columnGap, linkedVar: el.style.columnGap });
            createLinkedNumericInput(gapGroup, { el, label: 'Row Gap', property: 'rowGap', unit: 'px', initialValue: computedStyle.rowGap, linkedVar: el.style.rowGap });
            gridContainerGroup.appendChild(gapGroup);

            createSelectControl(gridContainerGroup, 'Auto Flow', ['row', 'column', 'row dense', 'column dense'], computedStyle.gridAutoFlow, v => { el.style.gridAutoFlow = v; saveState(); });
        }

        const parentStyle = el.parentElement ? window.getComputedStyle(el.parentElement) : null;
        if (parentStyle && parentStyle.display.includes('flex')) {
            const flexItemGroup = createGroupWithTitle(contentContainer, 'Flex Item', true);
            
            const grid = document.createElement('div');
            grid.className = 'grid grid-cols-1 gap-x-4';
            createLinkedNumericInput(grid, { el, label: 'Grow', property: 'flexGrow', unit: '', initialValue: computedStyle.flexGrow, linkedVar: el.style.flexGrow });
            createLinkedNumericInput(grid, { el, label: 'Shrink', property: 'flexShrink', unit: '', initialValue: computedStyle.flexShrink, linkedVar: el.style.flexShrink });
            createLinkedNumericInput(grid, { el, label: 'Order', property: 'order', unit: '', initialValue: computedStyle.order, linkedVar: el.style.order });
            // Basis is text, not numeric, so handle separately
            const basisGroup = document.createElement('div');
            const basisLabel = Object.assign(document.createElement('label'), {textContent: 'Basis:', className: 'text-xs text-gray-500'});
            const basisInput = Object.assign(document.createElement('input'), {type: 'text', value: el.style.flexBasis || 'auto', className: 'w-full text-xs p-1 border rounded'});
            basisInput.oninput = () => { el.style.flexBasis = basisInput.value; saveState(); };
            basisGroup.append(basisLabel, basisInput);
            grid.appendChild(basisGroup);

            flexItemGroup.appendChild(grid);

            createSelectControl(flexItemGroup, 'Align Self', ['auto', 'flex-start', 'flex-end', 'center', 'baseline', 'stretch'], el.style.alignSelf || 'auto', v => { el.style.alignSelf = v; saveState(); });
        }

        if (parentStyle && parentStyle.display.includes('grid')) {
            const gridItemGroup = createGroupWithTitle(contentContainer, 'Grid Item', true);
            
            const grid = document.createElement('div');
            grid.className = 'space-y-2';
            
            const createGridPosInput = (prop, label) => {
                 const group = document.createElement('div');
                 group.className = 'flex items-center space-x-2';
                 const labelEl = Object.assign(document.createElement('label'), {textContent: label, className: 'text-xs text-gray-500 w-20 flex-shrink-0'});
                 const inputEl = Object.assign(document.createElement('input'), {type: 'text', value: el.style[prop] || 'auto', className: 'w-full text-xs p-1 border rounded'});
                 inputEl.oninput = () => { el.style[prop] = inputEl.value; saveState(); };
                 group.append(labelEl, inputEl);
                 grid.appendChild(group);
            };
            createGridPosInput('gridColumnStart', 'Col Start');
            createGridPosInput('gridColumnEnd', 'Col End');
            createGridPosInput('gridRowStart', 'Row Start');
            createGridPosInput('gridRowEnd', 'Row End');

            gridItemGroup.appendChild(grid);
        }
    };

     const createGridTemplateControl = (parent, label, initialValue, onUpdate) => {
        let tracks = [];
        const container = document.createElement('div');
        container.className = 'mb-2';
        const labelEl = document.createElement('label');
        labelEl.className = 'text-xs text-gray-500 block ';
        labelEl.textContent = label + ':';
        container.appendChild(labelEl);

        const tracksContainer = document.createElement('div');
        tracksContainer.className = 'space-y-1';
        container.appendChild(tracksContainer);
        
        const addButton = document.createElement('button');
        addButton.textContent = '+ Añadir';
        addButton.className = 'w-full text-xs mt-2 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200';
        container.appendChild(addButton);
        
        const rebuildCSSValue = () => {
            const newValue = tracks.map(track => {
                if (track.unit === 'auto' || track.unit === 'min-content' || track.unit === 'max-content') {
                    return track.unit;
                }
                return `${track.value}${track.unit}`;
            }).join(' ');
            onUpdate(newValue || 'none');
        };

        const renderTracks = () => {
            tracksContainer.innerHTML = '';
            tracks.forEach((track, index) => {
                const trackEl = document.createElement('div');
                trackEl.className = 'flex items-center ';

                const valueInput = document.createElement('input');
                valueInput.type = 'number';
                valueInput.className = 'w-1/2 text-xs p-1 border rounded';
                valueInput.value = track.value;
                
                const unitSelect = document.createElement('select');
                unitSelect.className = 'w-1/2 text-xs p-1 border rounded';
                ['fr', 'px', '%', 'em', 'rem', 'auto', 'min-content', 'max-content'].forEach(unit => {
                    unitSelect.add(new Option(unit, unit));
                });
                unitSelect.value = track.unit;

                const isKeyword = ['auto', 'min-content', 'max-content'].includes(track.unit);
                valueInput.style.display = isKeyword ? 'none' : 'block';
                if (isKeyword) valueInput.value = '';

                valueInput.oninput = () => {
                    track.value = parseFloat(valueInput.value) || 0;
                    rebuildCSSValue();
                };

                unitSelect.onchange = () => {
                    track.unit = unitSelect.value;
                    const isNowKeyword = ['auto', 'min-content', 'max-content'].includes(track.unit);
                    valueInput.style.display = isNowKeyword ? 'none' : 'block';
                    if(isNowKeyword) track.value = '';
                    else if(!valueInput.value) valueInput.value = track.value = 1;
                    
                    rebuildCSSValue();
                };
                
                const removeBtn = document.createElement('button');
                removeBtn.textContent = '−';
                removeBtn.className = 'px-2 py-0.5 text-xs border rounded bg-red-100 text-red-700 hover:bg-red-200';
                removeBtn.onclick = () => {
                    tracks.splice(index, 1);
                    renderTracks();
                    rebuildCSSValue();
                };
                
                trackEl.append(valueInput, unitSelect, removeBtn);
                tracksContainer.appendChild(trackEl);
            });
        };
        
        addButton.onclick = () => {
            tracks.push({ value: 1, unit: 'fr' });
            renderTracks();
            rebuildCSSValue();
        };

        const parseInitialValue = (value) => {
            if (!value || value === 'none' || value === 'normal') return [];
            return value.split(/\s+/).filter(Boolean).map(part => {
                const match = part.match(/^(-?\d*\.?\d+)(.*)$/);
                if (match) {
                    return { value: parseFloat(match[1]), unit: match[2] || 'px' };
                }
                return { value: '', unit: part };
            });
        };

        tracks = parseInitialValue(initialValue);
        renderTracks();
        parent.appendChild(container);
    };

    const createPaddingControls = (parent, el) => {
        const contentContainer = createGroupWithTitle(parent, 'Relleno (Padding)', true);
        const computedStyle = window.getComputedStyle(el);
        const controlGrid = document.createElement('div');
        controlGrid.className = 'grid grid-cols-1 gap-x-4';
        [['Superior', 'Top'], ['Derecha', 'Right'], ['Inferior', 'Bottom'], ['Izquierda', 'Left']].forEach(([label, side]) => {
            const prop = `padding${side}`;
            createLinkedNumericInput(controlGrid, {
                el, label: label, property: prop, unit: 'px', min: 0,
                initialValue: computedStyle[prop], linkedVar: el.style[prop]
            });
        });
        contentContainer.appendChild(controlGrid);
    };

    const createMarginControls = (parent, el) => {
        const contentContainer = createGroupWithTitle(parent, 'Margen (Margin)', true);
        const computedStyle = window.getComputedStyle(el);
        const controlGrid = document.createElement('div');
        controlGrid.className = 'grid grid-cols-1 gap-x-4';
         ['Top', 'Right', 'Bottom', 'Left'].forEach(side => {
            const prop = `margin${side}`;
            createLinkedNumericInput(controlGrid, {
                el, label: side, property: prop, unit: 'px',
                initialValue: computedStyle[prop], linkedVar: el.style[prop]
            });
        });
        contentContainer.appendChild(controlGrid);
    };
    
    const createDimensionControls = (parent, el) => {
        const contentContainer = createGroupWithTitle(parent, 'Dimensiones', true);
        const computedStyle = window.getComputedStyle(el);
        const controlGrid = document.createElement('div');
        controlGrid.className = 'grid grid-cols-1 gap-x-4';
        createLinkedNumericInput(controlGrid, { el, label: 'Ancho', property: 'width', unit: 'px', min: 0, labelWidth: 'w-20', initialValue: computedStyle.width, linkedVar: el.style.width });
        createLinkedNumericInput(controlGrid, { el, label: 'Alto', property: 'height', unit: 'px', min: 0, labelWidth: 'w-20', initialValue: computedStyle.height, linkedVar: el.style.height });
        contentContainer.appendChild(controlGrid);
    };

    const createBorderControls = (parent, el) => {
        const contentContainer = createGroupWithTitle(parent, 'Borde y Contorno', true);
        const computedStyle = window.getComputedStyle(el);

        createLinkedColorControl(contentContainer, 'Color', {
            el, property: 'borderColor', 
            initialValue: computedStyle.borderColor, linkedVar: el.style.borderColor,
        });

        const controlGrid = document.createElement('div');
        controlGrid.className = 'grid grid-cols-1 gap-x-4 gap-y-2 mt-2';

        createLinkedNumericInput(controlGrid, { el, label: 'Ancho', property: 'borderWidth', unit: 'px', min: 0, initialValue: computedStyle.borderWidth, linkedVar: el.style.borderWidth });
        createLinkedNumericInput(controlGrid, { el, label: 'Radio', property: 'borderRadius', unit: 'px', min: 0, initialValue: computedStyle.borderRadius, linkedVar: el.style.borderRadius });
        
        const styleGroup = document.createElement('div');
        styleGroup.className = 'flex items-center ';
        const styleLabel = Object.assign(document.createElement('label'), {textContent: 'Estilo:', className: 'text-xs text-gray-500 w-20'});
        const styleSelect = document.createElement('select');
        styleSelect.className = 'w-full text-xs p-1 border rounded';
        ['none', 'solid', 'dashed', 'dotted', 'double'].forEach(style => {
            styleSelect.add(new Option(style.charAt(0).toUpperCase() + style.slice(1), style));
        });
        styleSelect.value = window.getComputedStyle(el).borderTopStyle;
        styleSelect.onchange = () => { el.style.borderStyle = styleSelect.value; saveState(); };
        styleGroup.append(styleLabel, styleSelect);
        controlGrid.appendChild(styleGroup);

        contentContainer.appendChild(controlGrid);
    };

    const createMultiShadowControls = (parent, el, options, onUpdate) => {
        const { title, type, maxShadows = 9 } = options;
        const contentContainer = createGroupWithTitle(parent, title, true);
        if (type === 'drop') contentContainer.parentElement.classList.add('drop-shadow-controls');
        
        let shadows = [];
        
        const addButton = document.createElement('button');
        addButton.textContent = '+ Añadir';
        addButton.className = 'bg-blue-100 text-blue-700 text-xs font-semibold py-1 px-2 rounded hover:bg-blue-200 mb-2';
        contentContainer.appendChild(addButton);

        const shadowListContainer = document.createElement('div');
        shadowListContainer.className = 'space-y-2';
        contentContainer.appendChild(shadowListContainer);
        
        const parsePart = (part) => (part && part.includes('var(')) ? part : (parseFloat(part) || 0);

        const applyAllShadows = () => {
            if (type === 'drop') {
                const filterValue = shadows.map(s => {
                     const x = typeof s.offsetX === 'string' ? s.offsetX : `${s.offsetX}px`;
                     const y = typeof s.offsetY === 'string' ? s.offsetY : `${s.offsetY}px`;
                     const b = typeof s.blur === 'string' ? s.blur : `${s.blur}px`;
                     return `drop-shadow(${x} ${y} ${b} ${s.color})`
                }).join(' ');
                contentContainer.parentElement.dataset.filterValue = filterValue;
                if (onUpdate) onUpdate();

            } else { 
                const allBoxShadows = (el.style.boxShadow || window.getComputedStyle(el).boxShadow || 'none').split(/,(?![^\(]*\))/);
                
                const otherShadows = allBoxShadows.filter(s => {
                   if (s.trim() === 'none' || s.trim() === '') return false;
                   const isInset = s.includes('inset');
                   return type === 'inner' ? !isInset : isInset;
                });

                const newShadows = shadows.map(s => {
                     const inset = type === 'inner' ? 'inset ' : '';
                     const x = typeof s.offsetX === 'string' ? s.offsetX : `${s.offsetX}px`;
                     const y = typeof s.offsetY === 'string' ? s.offsetY : `${s.offsetY}px`;
                     const b = typeof s.blur === 'string' ? s.blur : `${s.blur}px`;
                     const sp = typeof s.spread === 'string' ? s.spread : `${s.spread}px`;
                     return `${inset}${x} ${y} ${b} ${sp} ${s.color}`;
                });
                
                const finalShadows = [...otherShadows, ...newShadows];
                el.style.boxShadow = finalShadows.length > 0 ? finalShadows.join(', ') : 'none';
                saveState();
            }
        };

        const renderShadows = () => {
            shadowListContainer.innerHTML = '';
            shadows.forEach((shadow, index) => {
                const shadowUI = createSingleShadowUI(shadow, index, type);
                shadowListContainer.appendChild(shadowUI);
            });
            addButton.disabled = shadows.length >= maxShadows;
            addButton.style.opacity = shadows.length >= maxShadows ? '0.5' : '1';
        };

        const createSingleShadowUI = (shadow, index, shadowType) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'p-2 border rounded bg-white relative';

            const removeBtn = document.createElement('button');
            removeBtn.textContent = '×';
            removeBtn.className = 'absolute top-0 right-1 text-gray-400 hover:text-red-500 font-bold';
            removeBtn.onclick = () => {
                shadows.splice(index, 1);
                applyAllShadows();
                renderShadows();
            };
            wrapper.appendChild(removeBtn);

            const controlGrid = document.createElement('div');
            controlGrid.className = 'space-y-2 mb-2';

            const createInput = (prop, label) => {
                 const value = shadow[prop];
                const isLinked = typeof value === 'string' && value.includes('var(');
                createLinkedNumericInput(controlGrid, {
                    el, label, unit: 'px',
                    initialValue: isLinked ? 0 : value,
                    linkedVar: isLinked ? value : null,
                    onUpdate: (newValue) => {
                        if (typeof newValue === 'string' && newValue.includes('var(')) {
                            shadow[prop] = newValue;
                        } else {
                            shadow[prop] = parseFloat(newValue) || 0;
                        }
                        applyAllShadows();
                    }
                });
            };
            
            createInput('offsetX', 'Despl. X');
            createInput('offsetY', 'Despl. Y');
            createInput('blur', 'Desenfoque');
            if (shadowType !== 'drop') {
                createInput('spread', 'Extensión');
            }
            
            wrapper.appendChild(controlGrid);

            createLinkedColorControl(wrapper, 'Color', {
                initialValue: shadow.color,
                linkedVar: typeof shadow.color === 'string' && shadow.color.includes('var(') ? shadow.color : null,
                onUpdate: (newColor) => {
                    shadow.color = newColor;
                    applyAllShadows();
                }
            });
           

            return wrapper;
        };

        addButton.onclick = () => {
            if (shadows.length < maxShadows) {
                shadows.push({ offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: 'rgba(0,0,0,0.5)' });
                applyAllShadows();
                renderShadows();
            }
        };

        if (type === 'drop') {
            const rawFilter = el.style.filter;
            const computedFilter = window.getComputedStyle(el).filter;
            const sourceFilter = (rawFilter && rawFilter.includes('drop-shadow')) ? rawFilter : computedFilter;
            const existingFilters = (sourceFilter && sourceFilter !== 'none') ? sourceFilter.match(/drop-shadow\([^\)]+\)/g) || [] : [];
            
            shadows = existingFilters.map(s => {
                let content = s.replace('drop-shadow(', '').replace(')', '').trim();
                let color = 'rgba(0,0,0,1)';
                let valuesStr = content;
                const allMatches = [...content.matchAll(/(rgba?\(.+?\)|hsla?\(.+?\)|#[\da-fA-F]{3,8}|\b[a-zA-Z]+\b|var\(--[^)]+\))/g)];
                if (allMatches.length > 0) {
                    const lastMatch = allMatches[allMatches.length - 1];
                    color = lastMatch[0];
                    valuesStr = content.substring(0, lastMatch.index).trim();
                }
                const parts = valuesStr.split(/\s+/).filter(Boolean);
                return { 
                    offsetX: parsePart(parts[0]), 
                    offsetY: parsePart(parts[1]), 
                    blur: parsePart(parts[2]), 
                    color: color 
                };
            });
        } else { // box-shadow
            const sourceBoxShadow = el.style.boxShadow || window.getComputedStyle(el).boxShadow;
            const allBoxShadows = (sourceBoxShadow && sourceBoxShadow !== 'none') ? sourceBoxShadow.split(/,(?![^\(]*\))/): [];

             const relevantShadows = allBoxShadows.filter(s => {
                if (s.trim() === 'none' || s.trim() === '') return false;
                const isInset = s.includes('inset');
                return type === 'inner' ? isInset : !isInset;
             });

             shadows = relevantShadows.map(s => {
                let cleanShadow = s.replace('inset', '').trim();
                let color = 'rgba(0,0,0,1)';
                let valuesStr = cleanShadow;
                const allMatches = [...cleanShadow.matchAll(/(rgba?\(.+?\)|hsla?\(.+?\)|#[\da-fA-F]{3,8}|\b[a-zA-Z]+\b|var\(--[^)]+\))/g)];

                if (allMatches.length > 0) {
                    const lastMatch = allMatches[allMatches.length - 1];
                    color = lastMatch[0];
                    valuesStr = cleanShadow.substring(0, lastMatch.index).trim();
                }

                const parts = valuesStr.split(/\s+/).filter(Boolean);
                return { 
                    offsetX: parsePart(parts[0]), 
                    offsetY: parsePart(parts[1]), 
                    blur: parsePart(parts[2]), 
                    spread: parsePart(parts[3]), 
                    color: color 
                };
             });
        }
        
        renderShadows();
    };
    
    const createOuterBoxShadowControls = (parent, el) => {
        createMultiShadowControls(parent, el, { title: 'Sombra de Caja (Externa)', type: 'outer' });
    };
    
    const createInnerShadowControls = (parent, el) => {
        createMultiShadowControls(parent, el, { title: 'Sombra de Caja (Interna)', type: 'inner' });
    };

    const createDropShadowControls = (parent, el, onUpdate) => {
        createMultiShadowControls(parent, el, { title: 'Sombra de Filtro', type: 'drop' }, onUpdate);
    };

    const createCssFilterControls = (parent, el, onUpdate) => {
        const contentContainer = createGroupWithTitle(parent, 'Filtros CSS', true);
        contentContainer.parentElement.classList.add('css-filter-controls');

        const filterDefinitions = [
            { name: 'blur', min: 0, max: 20, unit: 'px', defaultValue: 0 },
            { name: 'brightness', min: 0, max: 200, unit: '%', defaultValue: 100 },
            { name: 'contrast', min: 0, max: 200, unit: '%', defaultValue: 100 },
            { name: 'saturate', min: 0, max: 300, unit: '%', defaultValue: 100 },
            { name: 'grayscale', min: 0, max: 100, unit: '%', defaultValue: 0 },
            { name: 'sepia', min: 0, max: 100, unit: '%', defaultValue: 0 },
            { name: 'invert', min: 0, max: 100, unit: '%', defaultValue: 0 },
            { name: 'hue-rotate', min: 0, max: 360, unit: 'deg', defaultValue: 0 },
        ];

        let activeFilters = {};

        const applyFilters = () => {
            const filterString = Object.entries(activeFilters)
                .map(([name, { value, unit }]) => {
                     if (typeof value === 'string' && value.includes('var(')) {
                         return `${name}(${value})`;
                     }
                     if (['brightness', 'contrast', 'saturate'].includes(name) && unit === '%') {
                        return `${name}(${(value / 100).toFixed(2)})`;
                     }
                     return `${name}(${value}${unit})`;
                })
                .join(' ');
            contentContainer.parentElement.dataset.filterValue = filterString;
            if (onUpdate) onUpdate();
        };

        const parseFilters = (filterString) => {
            const filters = {};
            filterDefinitions.forEach(filter => {
                const regex = new RegExp(`${filter.name}\\(([^\\)]+)\\)`);
                const match = filterString.match(regex);
                if (match) {
                    const valueStr = match[1];
                     if (valueStr.includes('var(')) {
                        filters[filter.name] = { value: valueStr, unit: filter.unit };
                        return;
                    }
                    let value = parseFloat(valueStr);
                    if (['brightness', 'contrast', 'saturate'].includes(filter.name) && !valueStr.includes('%')) {
                        value *= 100;
                    }
                    filters[filter.name] = { value: value, unit: filter.unit };
                }
            });
            return filters;
        };

        activeFilters = parseFilters(window.getComputedStyle(el).filter || 'none');
        
        filterDefinitions.forEach(filter => {
            const wrapper = document.createElement('div');
            wrapper.className = 'flex items-center  ';
            
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = !!activeFilters[filter.name];
            wrapper.appendChild(checkbox);

            const currentFilterState = activeFilters[filter.name];
            const initialValue = currentFilterState ? currentFilterState.value : filter.defaultValue;
            const isLinked = typeof initialValue === 'string' && initialValue.includes('var(');
            
            const controlContainer = document.createElement('div');
            controlContainer.className = 'flex-grow';

            const numericControl = createLinkedNumericInput(controlContainer, {
                el,
                label: filter.name,
                unit: filter.unit,
                min: filter.min,
                max: filter.max,
                step: filter.name.includes('rotate') ? 1 : (filter.unit === 'px' ? 1 : 0.1),
                initialValue: initialValue,
                linkedVar: isLinked ? initialValue : null,
                onUpdate: (newValue) => {
                    const value = isNaN(parseFloat(newValue)) ? newValue : parseFloat(newValue);
                    activeFilters[filter.name] = { value: value, unit: filter.unit };
                    applyFilters();
                }
            });
            
            wrapper.appendChild(controlContainer);

            const setDisabled = (disabled) => {
               wrapper.querySelectorAll('input:not([type=checkbox])').forEach(el => el.disabled = disabled);
            };

            checkbox.onchange = () => {
                if (checkbox.checked) {
                    setDisabled(false);
                    if (!activeFilters[filter.name]) {
                        activeFilters[filter.name] = { value: filter.defaultValue, unit: filter.unit };
                        // Re-render the control to update its initial value
                        wrapper.querySelector('.flex-grow').innerHTML = '';
                        createLinkedNumericInput(wrapper.querySelector('.flex-grow'), {
                             el, label: filter.name, unit: filter.unit, min: filter.min, max: filter.max,
                             initialValue: filter.defaultValue, linkedVar: null,
                             onUpdate: (newValue) => {
                                 const value = isNaN(parseFloat(newValue)) ? newValue : parseFloat(newValue);
                                 activeFilters[filter.name] = { value, unit: filter.unit };
                                 applyFilters();
                             }
                        });
                    }
                    applyFilters();
                } else {
                    setDisabled(true);
                    delete activeFilters[filter.name];
                    applyFilters();
                }
            };

            setDisabled(!checkbox.checked);
            contentContainer.appendChild(wrapper);
        });
    };
    
    const createTransformControls = (parent, el) => {
        const container = createGroupWithTitle(parent, 'Transformaciones', true);

        let transformState = {};

        const applyTransforms = () => {
            const parts = [];
            // Ensure consistent order
            const order = ['translateX', 'translateY', 'scaleX', 'scaleY', 'rotate', 'skewX', 'skewY'];
            order.forEach(key => {
                const value = transformState[key]?.value;
                const unit = transformState[key]?.unit || '';
                if (value === undefined) return;
                
                if (typeof value === 'string' && value.includes('var(')) {
                     parts.push(`${key}(${value})`);
                } else if (value !== transformState[key].defaultValue) {
                     parts.push(`${key}(${value}${unit})`);
                }
            });
            
            el.style.transform = parts.join(' ') || 'none';
            mostrarResizer(el);
            saveState();
        };

        const parseTransform = (transformString) => {
            const defs = {
                translateX: { unit: 'px', defaultValue: 0 }, translateY: { unit: 'px', defaultValue: 0 },
                scaleX: { unit: '', defaultValue: 1 }, scaleY: { unit: '', defaultValue: 1 },
                rotate: { unit: 'deg', defaultValue: 0 },
                skewX: { unit: 'deg', defaultValue: 0 }, skewY: { unit: 'deg', defaultValue: 0 }
            };

            const state = {};
             Object.keys(defs).forEach(key => {
                state[key] = { ...defs[key], value: defs[key].defaultValue };
                const regex = new RegExp(`${key}\\(([^\\)]+)\\)`);
                const match = transformString.match(regex);
                if (match) {
                    const valStr = match[1];
                    if (valStr.includes('var(')) {
                        state[key].value = valStr;
                    } else {
                        state[key].value = parseFloat(valStr) || defs[key].defaultValue;
                    }
                }
            });

            return state;
        };

        transformState = parseTransform(el.style.transform || window.getComputedStyle(el).transform);
        
        const createTransformInput = (prop, label, options) => {
            createLinkedNumericInput(container, {
                el, label,
                unit: transformState[prop].unit,
                min: options.min, max: options.max, step: options.step,
                initialValue: transformState[prop].value,
                linkedVar: typeof transformState[prop].value === 'string' ? transformState[prop].value : null,
                onUpdate: (newValue) => {
                    transformState[prop].value = isNaN(parseFloat(newValue)) ? newValue : parseFloat(newValue);
                    applyTransforms();
                }
            });
        };

        const sectionTitle = (text) => {
            const p = document.createElement('p');
            p.className = 'text-xs font-semibold text-gray-600 mt-2 ';
            p.textContent = text;
            return p;
        };
        
        container.appendChild(sectionTitle('Trasladar'));
        createTransformInput('translateX', 'X', { min: -1000, max: 1000, step: 1 });
        createTransformInput('translateY', 'Y', { min: -1000, max: 1000, step: 1 });
        
        container.appendChild(sectionTitle('Escalar'));
        createTransformInput('scaleX', 'X', { min: 0, max: 10, step: 0.01 });
        createTransformInput('scaleY', 'Y', { min: 0, max: 10, step: 0.01 });

        container.appendChild(sectionTitle('Rotar'));
        createTransformInput('rotate', 'Z', { min: -360, max: 360, step: 1 });
        
        container.appendChild(sectionTitle('Inclinar'));
        createTransformInput('skewX', 'X', { min: -90, max: 90, step: 1 });
        createTransformInput('skewY', 'Y', { min: -90, max: 90, step: 1 });
    };
    
    const parseCSSGradient = (bgImage) => {
        if (!bgImage || bgImage.trim() === 'none' || !bgImage.includes('gradient')) return null;
    
        try {
            const typeMatch = bgImage.match(/(linear|radial|conic)-gradient/);
            if (!typeMatch) return null;
    
            const type = typeMatch[1];
            const contentMatch = bgImage.match(new RegExp(`${type}-gradient\\((.*)\\)`));
            if (!contentMatch) return null;
    
            let content = contentMatch[1];
    
            // 1. Extraer todas las paradas de color primero
            const stops = [];
            const colorStopRegex = /(rgba?\(.+?\)|hsla?\(.+?\)|#[\da-fA-F]{3,8}|\b[a-zA-Z]+\b|var\(--[^)]+\))(\s+[-\d\.]+(?:%|px|deg)?)?/g;
            
            let paramStr = content.replace(colorStopRegex, (match, color, pos) => {
                stops.push({
                    color: color.trim(),
                    pos: pos ? pos.trim() : null
                });
                return '';
            }).trim();
    
            // Limpiar comas residuales de la cadena de parámetros
            if (paramStr.startsWith(',')) paramStr = paramStr.substring(1).trim();
            if (paramStr.endsWith(',')) paramStr = paramStr.slice(0, -1).trim();
    
            // 2. Procesar las paradas de color para asignar posiciones
            if (stops.length > 0) {
                // Asignar 0% y 100% si no están definidos
                if (stops[0].pos === null) stops[0].pos = '0%';
                if (stops[stops.length - 1].pos === null) stops[stops.length - 1].pos = '100%';
    
                // Interpolar posiciones nulas
                let lastDefinedIndex = -1;
                for (let i = 0; i < stops.length; i++) {
                    if (stops[i].pos !== null) {
                        const currentPos = parseFloat(stops[i].pos);
                        const currentUnit = stops[i].pos.replace(/[-\d\.]+/g, '') || '%';
    
                        if (lastDefinedIndex !== -1 && i - lastDefinedIndex > 1) {
                            const startStop = stops[lastDefinedIndex];
                            const startPos = parseFloat(startStop.pos);
                            const steps = i - lastDefinedIndex;
    
                            for (let j = 1; j < steps; j++) {
                                const intermediateStop = stops[lastDefinedIndex + j];
                                const newPos = startPos + (currentPos - startPos) * j / steps;
                                intermediateStop.pos = `${newPos.toFixed(2)}${currentUnit}`;
                            }
                        }
                        lastDefinedIndex = i;
                    }
                }
            }
    
            // 3. Analizar los parámetros restantes
            const state = {
                type,
                angle: '180deg',
                shape: 'ellipse',
                position: { x: '50%', y: '50%' },
                stops: stops
            };
    
            if (paramStr) {
                const params = paramStr.split(/\s+/);
                if (type === 'linear') {
                    if (paramStr.includes('deg') || paramStr.includes('turn')) {
                        state.angle = paramStr;
                    } else if (paramStr.includes('to ')) {
                        state.angle = paramStr; // 'to right', 'to bottom left', etc.
                    }
                } else { // Radial o Conic
                    const fromMatch = paramStr.match(/from\s+([-\d\.]+(?:deg|turn))/);
                    if (fromMatch) state.angle = fromMatch[1];
    
                    if (paramStr.includes('circle') || paramStr.includes('ellipse')) {
                        state.shape = paramStr.includes('circle') ? 'circle' : 'ellipse';
                    }
    
                    const atMatch = paramStr.match(/at\s+([-\d\.]+%?)\s+([-\d\.]+%?)/);
                    if (atMatch) {
                        state.position.x = atMatch[1];
                        state.position.y = atMatch[2];
                    }
                }
            }
    
            return state;
    
        } catch (e) {
            console.error("Error parsing gradient:", e, "Input:", bgImage);
            return null;
        }
    };

    // --- INICIO: SECCIÓN DE CÓDIGO CORREGIDA PARA FONDOS ---
    const createBackgroundControls = (parent, el) => {
        const container = createGroupWithTitle(parent, 'Fondo', false);
        const computedStyle = window.getComputedStyle(el);
        let gradientsState = [];

        const formatUnit = (value, unit) => {
            if (typeof value === 'string' && value.includes('var(')) return value;
            return `${value}${unit}`;
        };

        const applyAllGradients = () => {
            if (gradientsState.length === 0) {
                el.style.backgroundImage = 'none';
            } else {
                const gradientStrings = gradientsState.map(state => {
                    if (!state.gradientData) return '';
                    const { type, angle, shape, position, stops } = state.gradientData;
                    const stopsString = stops.map(s => `${s.color} ${s.pos}`).join(', ');
                    
                    let params = [];
                    if (type === 'linear') {
                        if (angle !== '180deg') params.push(angle);
                    } else { // Radial or Conic
                        if (type === 'conic' && angle !== '0deg') params.push(`from ${angle}`);
                        if (type === 'radial' && shape !== 'ellipse') params.push(shape);
                        if (position.x !== '50%' || position.y !== '50%') params.push(`at ${position.x} ${position.y}`);
                    }
                    
                    const paramsString = params.length > 0 ? params.join(' ') + ', ' : '';
                    return `${type}-gradient(${paramsString}${stopsString})`;
                });

                el.style.backgroundImage = gradientStrings.join(', ');
                el.style.backgroundBlendMode = gradientsState.map(s => s.blendMode).join(', ');
            }
            saveState();
        };
        
        let gradientListContainer;

        const renderAllGradientsUI = () => {
            if (!gradientListContainer) return;
            gradientListContainer.innerHTML = '';
            gradientsState.forEach((grad, index) => {
                const gradientUI = createSingleGradientUI(grad, index);
                gradientListContainer.appendChild(gradientUI);
            });
        };

        const createSingleGradientUI = (gradientState, index) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'p-2 border rounded bg-gray-100 mb-2';
            const headerRow = document.createElement('div');
            headerRow.className = 'flex justify-between items-center mb-2';
            const title = Object.assign(document.createElement('h4'), { className: 'text-xs font-bold', textContent: `Degradado ${index + 1}` });
            const removeBtn = Object.assign(document.createElement('button'), { textContent: '×', className: 'text-gray-500 hover:text-red-600 font-bold' });
            removeBtn.onclick = () => {
                gradientsState.splice(index, 1);
                renderAllGradientsUI();
                applyAllGradients();
            };
            headerRow.append(title, removeBtn);
            wrapper.appendChild(headerRow);
            createSelectControl(wrapper, 'Modo Fusión:', ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'], gradientState.blendMode, v => {
                gradientState.blendMode = v;
                applyAllGradients();
            });
            const topControls = document.createElement('div');
            topControls.className = 'space-y-2 mb-2 mt-2';
            createSelectControl(topControls, 'Tipo:', ['linear', 'radial', 'conic'], gradientState.gradientData.type, v => {
                gradientState.gradientData.type = v;
                applyAllGradients();
                renderAllGradientsUI();
            });
            const angleGroup = createLinkedNumericInput(document.createElement('div'), { label: 'Ángulo', unit: 'deg', varType: 'Grados', initialValue: parseFloat(gradientState.gradientData.angle), onUpdate: v => { gradientState.gradientData.angle = (isNaN(parseFloat(v)) ? v : `${v}deg`); applyAllGradients(); } });
            const shapeGroup = createSelectControl(document.createElement('div'), 'Forma:', ['circle', 'ellipse'], gradientState.gradientData.shape, v => { gradientState.gradientData.shape = v; applyAllGradients(); });
            const posContainer = document.createElement('div');
            posContainer.className = 'flex flex-col space-y-1';
            createLinkedNumericInput(posContainer, { label: 'Pos X', unit: '%', varType: ['Medida', 'Porcentaje'], initialValue: parseFloat(gradientState.gradientData.position.x), onUpdate: v => { gradientState.gradientData.position.x = (isNaN(parseFloat(v)) ? v : `${v}%`); applyAllGradients(); } });
            createLinkedNumericInput(posContainer, { label: 'Pos Y', unit: '%', varType: ['Medida', 'Porcentaje'], initialValue: parseFloat(gradientState.gradientData.position.y), onUpdate: v => { gradientState.gradientData.position.y = (isNaN(parseFloat(v)) ? v : `${v}%`); applyAllGradients(); } });
            topControls.append(angleGroup, shapeGroup, posContainer);
            wrapper.appendChild(topControls);
            const stopsLabel = Object.assign(document.createElement('label'), { textContent: 'Paradas de Color:', className: 'text-xs font-semibold text-gray-600 block mt-2' });
            const stopsContainer = document.createElement('div');
            stopsContainer.className = 'space-y-1 max-h-24 overflow-y-auto p-1 bg-white rounded border';
            const addStopBtn = Object.assign(document.createElement('button'), { textContent: '+ Añadir Parada', className: 'w-full text-xs mt-2 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200' });
            
            const renderStops = () => {
                stopsContainer.innerHTML = '';
                gradientState.gradientData.stops.forEach((stop, stopIndex) => {
                    const stopRow = document.createElement('div');
                    stopRow.className = 'flex items-center p-1 bg-white border rounded';
                    createLinkedColorControl(stopRow, null, { initialValue: stop.color, onUpdate: v => { stop.color = v; applyAllGradients(); }, labelWidth: 'w-0', extraClasses: 'flex-grow' });
                    createLinkedNumericInput(stopRow, { min: 0, max: 100, unit: '%', varType: ['Medida', 'Porcentaje'], extraClasses: 'w-32', initialValue: parseFloat(stop.pos), onUpdate: v => { stop.pos = (isNaN(parseFloat(v)) ? v : `${v}%`); applyAllGradients(); } });
                    const removeStopBtn = Object.assign(document.createElement('button'), { textContent: '×', className: 'ml-auto text-gray-400 hover:text-red-500 font-bold flex-shrink-0' });
                    removeStopBtn.onclick = () => {
                        if (gradientState.gradientData.stops.length > 2) {
                            gradientState.gradientData.stops.splice(stopIndex, 1);
                            renderStops();
                            applyAllGradients();
                        }
                    };
                    stopRow.appendChild(removeStopBtn);
                    stopsContainer.appendChild(stopRow);
                });
            };

            addStopBtn.onclick = () => { gradientState.gradientData.stops.push({ color: '#000000', pos: '100%' }); renderStops(); applyAllGradients(); };
            angleGroup.style.display = ['linear', 'conic'].includes(gradientState.gradientData.type) ? 'flex' : 'none';
            shapeGroup.style.display = gradientState.gradientData.type === 'radial' ? 'flex' : 'none';
            posContainer.style.display = ['radial', 'conic'].includes(gradientState.gradientData.type) ? 'flex' : 'none';
            wrapper.append(stopsLabel, stopsContainer, addStopBtn);
            renderStops();
            return wrapper;
        };

        const solidContent = document.createElement('div');
        const gradientContent = document.createElement('div');
        const imageContent = document.createElement('div');

        const createImageContent = () => {
            imageContent.innerHTML = '';
            const computedStyle = window.getComputedStyle(el);

            // --- Control de URL y carga de archivo ---
            const urlGroup = document.createElement('div');
            urlGroup.className = 'flex items-center space-x-2';
            const urlInput = Object.assign(document.createElement('input'), {type: 'text', placeholder: 'url(...) o pegar enlace', className: 'w-full text-xs p-1 border rounded'});
            const fileInput = Object.assign(document.createElement('input'), {type: 'file', accept: 'image/*', className: 'hidden'});
            const selectFileBtn = Object.assign(document.createElement('button'), {textContent: 'Seleccionar', className: 'text-xs bg-gray-200 px-2 py-1 rounded hover:bg-gray-300 flex-shrink-0'});
            
            urlGroup.append(urlInput, selectFileBtn);
            imageContent.appendChild(urlGroup);
            imageContent.appendChild(fileInput);

            const currentBgImage = computedStyle.backgroundImage;
            urlInput.value = currentBgImage.includes('url') ? currentBgImage : '';

            urlInput.onchange = () => {
                let value = urlInput.value.trim();
                if (value && !value.startsWith('url(')) {
                    value = `url('${value}')`;
                }
                el.style.backgroundImage = value || 'none';
                saveState();
            };
            
            selectFileBtn.onclick = () => fileInput.click();
            fileInput.onchange = (e) => {
                const file = e.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (re) => {
                        const dataUrl = re.target.result;
                        el.style.backgroundImage = `url('${dataUrl}')`;
                        urlInput.value = `url('${dataUrl}')`;
                        saveState();
                    };
                    reader.readAsDataURL(file);
                }
            };
            
            // --- Contenedor para el resto de controles CSS ---
            const controlsContainer = document.createElement('div');
            controlsContainer.className = 'space-y-2 mt-2';
            
            // Control para 'background-repeat'
            createSelectControl(controlsContainer, 'Repetir', ['repeat', 'repeat-x', 'repeat-y', 'no-repeat', 'space', 'round'], computedStyle.backgroundRepeat, v => { 
                el.style.backgroundRepeat = v; 
                saveState(); 
            }, 'mt-2');

            // Control para 'background-size'
            const sizeContainer = document.createElement('div');
            sizeContainer.className = 'flex items-center space-x-2';
            const sizeLabel = Object.assign(document.createElement('label'), {textContent: 'Tamaño:', className: 'text-xs text-gray-500 w-20 flex-shrink-0'});
            const sizeSelect = document.createElement('select');
            sizeSelect.className = 'w-full text-xs p-1 border rounded';
            ['auto', 'cover', 'contain'].forEach(opt => sizeSelect.add(new Option(opt, opt)));
            
            // Determinar valor inicial
            const currentSize = computedStyle.backgroundSize;
            if (['cover', 'contain', 'auto'].includes(currentSize)) {
                sizeSelect.value = currentSize;
            } else {
                sizeSelect.value = 'auto';
            }
            
            sizeSelect.onchange = (e) => {
                el.style.backgroundSize = e.target.value;
                saveState();
            };
            
            sizeContainer.append(sizeLabel, sizeSelect);
            controlsContainer.appendChild(sizeContainer);

            // Control para 'background-position'
            const posContainer = document.createElement('div');
            posContainer.className = 'grid grid-cols-2 gap-x-2';
            
            ['X', 'Y'].forEach(axis => {
                const prop = `backgroundPosition${axis}`;
                const currentPos = computedStyle[prop] || '50%';
                const numericValue = parseFloat(currentPos) || 50;
                
                createLinkedNumericInput(posContainer, {
                    el, 
                    label: `Pos ${axis}`, 
                    property: prop, 
                    unit: '%', 
                    varType: ['Medida', 'Porcentaje'],
                    initialValue: numericValue,
                    linkedVar: el.style[prop],
                    min: 0,
                    max: 100,
                    step: 1
                });
            });
            
            controlsContainer.appendChild(posContainer);
            
            // Controles adicionales
            createSelectControl(controlsContainer, 'Adjunto', ['scroll', 'fixed', 'local'], computedStyle.backgroundAttachment, v => { 
                el.style.backgroundAttachment = v; 
                saveState(); 
            });
            
            createSelectControl(controlsContainer, 'Origen', ['border-box', 'padding-box', 'content-box'], computedStyle.backgroundOrigin, v => { 
                el.style.backgroundOrigin = v; 
                saveState(); 
            });
            
            createSelectControl(controlsContainer, 'Recorte', ['border-box', 'padding-box', 'content-box', 'text'], computedStyle.backgroundClip, v => { 
                el.style.backgroundClip = v; 
                saveState(); 
            });

            imageContent.appendChild(controlsContainer);
            
            // --- Botón para quitar la imagen ---
            const removeImgBtn = Object.assign(document.createElement('button'), {textContent: 'Quitar Imagen', className: 'w-full text-xs mt-2 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200'});
            removeImgBtn.onclick = () => {
                el.style.backgroundImage = 'none';
                urlInput.value = '';
                saveState();
            };
            imageContent.appendChild(removeImgBtn);
        };

        const header = document.createElement('div');
        header.className = 'flex items-center justify-between mb-2';
        const typeToggle = document.createElement('div');
        typeToggle.className = 'flex items-center border rounded-md p-0.5 text-xs var-input-group';
        header.append(typeToggle);
        container.appendChild(header);

        const solidBtn = Object.assign(document.createElement('button'), { textContent: 'Sólido', className: 'px-2 py-0.5 rounded-md' });
        const gradientBtn = Object.assign(document.createElement('button'), { textContent: 'Degradado', className: 'px-2 py-0.5 rounded-md' });
        const imageBtn = Object.assign(document.createElement('button'), { textContent: 'Imagen', className: 'px-2 py-0.5 rounded-md' });
        typeToggle.append(solidBtn, gradientBtn, imageBtn);

        const showContent = (type) => {
            solidContent.style.display = type === 'solid' ? 'block' : 'none';
            gradientContent.style.display = type === 'gradient' ? 'block' : 'none';
            imageContent.style.display = type === 'image' ? 'block' : 'none';
            solidBtn.classList.toggle('active', type === 'solid');
            gradientBtn.classList.toggle('active', type === 'gradient');
            imageBtn.classList.toggle('active', type === 'image');
        };

        solidBtn.onclick = () => { showContent('solid'); gradientsState = []; el.style.backgroundImage = 'none'; el.style.backgroundColor = 'rgba(0,0,0,0)'; saveState(); mostrarCodigoEnPanel(el); };
        gradientBtn.onclick = () => {
            showContent('gradient');
            if (gradientsState.length === 0) {
                gradientsState.push({ gradientData: { type: 'linear', angle: '90deg', shape: 'circle', position: { x: '50%', y: '50%' }, stops: [{ color: '#ffffff', pos: '0%' }, { color: '#000000', pos: '100%' }] }, blendMode: 'normal' });
            }
            el.style.backgroundColor = 'transparent';
            renderAllGradientsUI();
            applyAllGradients();
        };
        imageBtn.onclick = () => { showContent('image'); el.style.backgroundColor = 'transparent'; if (!el.style.backgroundImage || !el.style.backgroundImage.includes('url')) { el.style.backgroundImage = 'none'; } createImageContent(); saveState(); };

        createLinkedColorControl(solidContent, 'Color', { el, property: 'backgroundColor', initialValue: computedStyle.backgroundColor, linkedVar: el.style.backgroundColor, onUpdate: (v) => { if (solidBtn.classList.contains('active')) { el.style.backgroundColor = v; el.style.backgroundImage = 'none'; saveState(); } } });
        const removeBgButton = Object.assign(document.createElement('button'), { textContent: 'Quitar Fondo', className: 'w-full text-xs mt-2 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200' });
        removeBgButton.onclick = () => { el.style.backgroundImage = 'none'; el.style.backgroundColor = 'transparent'; gradientsState = []; renderAllGradientsUI(); saveState(); mostrarCodigoEnPanel(el); };
        solidContent.appendChild(removeBgButton);

        gradientListContainer = document.createElement('div');
        const addGradientBtn = Object.assign(document.createElement('button'), { textContent: '+ Añadir Degradado', className: 'w-full text-xs mt-2 py-1 bg-green-100 text-green-700 rounded hover:bg-green-200' });
        addGradientBtn.onclick = () => { gradientsState.push({ gradientData: { type: 'linear', angle: '90deg', shape: 'circle', position: { x: '50%', y: '50%' }, stops: [{ color: '#ffffff', pos: '0%' }, { color: '#000000', pos: '100%' }] }, blendMode: 'normal' }); renderAllGradientsUI(); applyAllGradients(); };
        gradientContent.append(gradientListContainer, addGradientBtn);
        
        container.append(solidContent, gradientContent, imageContent);

        const computedBgImage = computedStyle.backgroundImage;
        const computedBlendModes = computedStyle.backgroundBlendMode.split(',').map(s => s.trim());
        if (computedBgImage.includes('url')) {
            showContent('image');
            createImageContent();
        } else if (computedBgImage.includes('gradient')) {
            const allGradients = computedBgImage.split(/,(?![^\(]*\))/).map(s => s.trim());
            gradientsState = allGradients.map((grad, i) => ({ gradientData: parseCSSGradient(grad), blendMode: computedBlendModes[i] || 'normal' })).filter(g => g.gradientData);
            showContent('gradient');
            renderAllGradientsUI();
        } else {
            showContent('solid');
        }
    };
    // --- FIN: SECCIÓN DE CÓDIGO CORREGIDA PARA FONDOS ---


    const mostrarCodigoEnPanel = (element) => {
        if (!mostrarCodigoActivo || !element) return;
        contenidoCodigo.innerHTML = element.outerHTML.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
        const variablesContainer = document.getElementById('codigo-variables-content');
        variablesContainer.innerHTML = '';
        populateVariablesForElement(variablesContainer, element);
        panelCodigo.classList.remove('hidden');
    };

    enviarBtn.addEventListener('click', () => {
        if (listaElementosLLM.length === 0 || !instruccionInput.value) return;
        const datosParaLLM = {
            instruccion: instruccionInput.value,
            elementosPrincipales: listaElementosLLM.filter(item => item.isPrimary).map(item => ({ tag: item.element.tagName, html: item.element.outerHTML })),
            elementosSecundarios: listaElementosLLM.filter(item => !item.isPrimary).map(item => ({ tag: item.element.tagName, html: item.element.outerHTML }))
        };
        console.log('--- ENVIANDO DATOS AL LLM ---', JSON.stringify(datosParaLLM, null, 2));
        alert('Datos enviados a la consola (simulación). Presiona F12 para verlos.');
        limpiarListaLLM();
    });

    const setupHtmlLoader = () => {
        const loadButton = document.getElementById('load-html-button');
        const fileInput = document.getElementById('html-loader');
        if (loadButton && fileInput) {
            loadButton.onclick = () => fileInput.click();
            fileInput.onchange = event => {
                const file = event.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = e => {
                    const fileContent = e.target.result;

                    // Marcadores para buscar nuestro bloque de datos
                    const startMarker = '<!-- EDITOR_DATA_START';
                    const endMarker = 'EDITOR_DATA_END -->';

                    const dataStartIndex = fileContent.indexOf(startMarker);
                    const dataEndIndex = fileContent.indexOf(endMarker);

                    // Restablecer el estado del editor antes de cargar
                    reiniciarInspeccionSimple();
                    limpiarListaLLM();
                    historyStack = [];

                    if (dataStartIndex !== -1 && dataEndIndex !== -1) {
                        // CASO 1: Archivo con datos del editor
                        console.log("Archivo con datos del editor encontrado.");
                        
                        const jsonString = fileContent.substring(dataStartIndex + startMarker.length, dataEndIndex).trim();
                        try {
                            const parsedData = JSON.parse(jsonString);
                            globalVariables = parsedData.globalVariables || [];
                        } catch (err) {
                            console.error("Error al parsear los datos de las variables:", err);
                            showFeedback('Error al leer datos del editor.', '#ef4444', document.body);
                            globalVariables = []; // Restablecer en caso de error
                        }
                        
                        const contentBeforeData = fileContent.substring(0, dataStartIndex).trim();
                        const bodyRegex = /<body[^>]*>([\s\S]*)/i;
                        const bodyMatch = contentBeforeData.match(bodyRegex);

                        mainContentWrapper.innerHTML = (bodyMatch && bodyMatch[1]) ? bodyMatch[1].trim() : contentBeforeData;
                        
                    } else {
                        // CASO 2: Archivo HTML normal
                        console.log("Archivo HTML normal detectado.");
                        globalVariables = [];
                        
                        const bodyRegex = /<body[^>]*>([\s\S]*)<\/body>/i;
                        const bodyMatch = fileContent.match(bodyRegex);
                        mainContentWrapper.innerHTML = (bodyMatch && bodyMatch[1]) ? bodyMatch[1].trim() : fileContent;
                    }

                    // Actualizar la UI y aplicar el estado cargado
                    renderGlobalVariables();
                    applyGlobalVariables();
                    actualizarPanelWidgets(); // El panel de widgets no se ve afectado por la carga de archivos
                    inicializarArbol();
                    saveState();
                    showFeedback('Archivo cargado con éxito.', '#3b82f6', document.body);
                };
                reader.readAsText(file);
                fileInput.value = '';
            };
        }
    };

    const exportarHTML = async () => {
        // 1. Obtener el contenido HTML del wrapper principal
        const contenidoModificado = mainContentWrapper.innerHTML;

        // 2. Preparar los datos del editor (solo variables globales) para guardarlos
        const dataToStore = {
            globalVariables: globalVariables,
        };
        const dataString = JSON.stringify(dataToStore, null, 2);
        const commentBlock = `\n<!-- EDITOR_DATA_START\n${dataString}\nEDITOR_DATA_END -->`;

        // 3. Obtener los scripts y estilos necesarios para que la página sea autónoma
        const tailwindScript = document.querySelector('script[src*="tailwindcss.com"]').outerHTML;
        const customStyles = document.querySelector('style:not(#global-vars-style-tag)').outerHTML;

        // 4. Ensamblar el documento HTML completo
        const htmlCompleto = `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Página Exportada</title>
    ${tailwindScript}
    ${customStyles}
    <style id="global-vars-style-tag"></style>
</head>
<body class="bg-gray-100 font-sans">
    ${contenidoModificado}
    ${commentBlock}
</body>
</html>`;

        const blob = new Blob([htmlCompleto.trim()], { type: 'text/html' });

        try {
            const fileHandle = await window.showSaveFilePicker({
                suggestedName: 'pagina_exportada.html',
                types: [{
                    description: 'Archivos HTML',
                    accept: { 'text/html': ['.html'] },
                }],
            });

            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            showFeedback('HTML Guardado Exitosamente', '#22c55e', document.body);

        } catch (error) {
            console.log('Fallback a descarga directa:', error);
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'pagina_exportada.html';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showFeedback('HTML Descargado', '#22c55e', document.body);
        }
    };
    
    // --- START: Project Save/Load Logic ---
    const guardarProyecto = async () => {
        const projectData = {
            __projectFormat__: 'editor-live-v1',
            htmlContent: mainContentWrapper.innerHTML,
            globalVariables: globalVariables,
            widgets: listaWidgets,
            qaTests: listaTestsQA,
            qaNotes: document.getElementById('qa-session-notes').value,
        };

        const jsonString = JSON.stringify(projectData, null, 2);
        const blob = new Blob([jsonString], { type: 'application/json' });
        
         try {
            const fileHandle = await window.showSaveFilePicker({
                suggestedName: 'proyecto-editor.json',
                types: [{
                    description: 'Archivos de Proyecto del Editor',
                    accept: { 'application/json': ['.json'] },
                }],
            });
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            showFeedback('Proyecto guardado con éxito.', '#6366f1', document.body);
        } catch (error) {
            console.log('Guardado de proyecto cancelado, usando fallback.', error);
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'proyecto-editor.json';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }
    };

    const cargarProyecto = (event) => {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const projectData = JSON.parse(e.target.result);

                if (projectData.__projectFormat__ !== 'editor-live-v1') {
                    showFeedback('Archivo de proyecto no válido.', '#ef4444', document.body);
                    return;
                }

                // Restore state from project data
                mainContentWrapper.innerHTML = projectData.htmlContent || '';
                globalVariables = projectData.globalVariables || [];
                listaWidgets = projectData.widgets || [];
                listaTestsQA = projectData.qaTests || [];
                document.getElementById('qa-session-notes').value = projectData.qaNotes || '';
                
                // Reset and update all UI
                reiniciarInspeccionSimple();
                limpiarListaLLM();
                historyStack = [];
                
                renderGlobalVariables();
                applyGlobalVariables();
                actualizarPanelWidgets();
                renderizarListaTests();
                inicializarArbol();
                saveState(); // Set the loaded state as the initial history point

                showFeedback('Proyecto cargado con éxito.', '#3b82f6', document.body);

            } catch (error) {
                console.error("Error al cargar el proyecto:", error);
                showFeedback('Error al leer el archivo de proyecto.', '#ef4444', document.body);
            }
        };
        reader.readAsText(file);
        event.target.value = ''; // Allow re-loading the same file
    };

    const setupProjectHandlers = () => {
        const saveBtn = document.getElementById('save-project-button');
        const loadBtn = document.getElementById('load-project-button');
        const fileInput = document.getElementById('project-loader');

        saveBtn.addEventListener('click', guardarProyecto);
        loadBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', cargarProyecto);
    };
    // --- END: Project Save/Load Logic ---


    const actualizarPanelWidgets = () => {
        widgetItemList.innerHTML = '';
        if (listaWidgets.length === 0) {
            widgetItemList.innerHTML = '<li class="text-gray-400 italic text-xs px-2">Usa Ctrl+Q en un elemento para guardarlo aquí.</li>';
            return;
        }

        listaWidgets.forEach((widget, index) => {
            const li = document.createElement('li');
            li.className = 'widget-item p-2 border rounded-md flex flex-col items-start';
            li.draggable = true;
            li.dataset.widgetIndex = index;

            const infoRow = document.createElement('div');
            infoRow.className = 'flex justify-between items-center w-full';

            const nameSpan = document.createElement('span');
            nameSpan.textContent = widget.name;
            nameSpan.className = 'font-semibold text-sm flex-grow mr-2';

            const controlsDiv = document.createElement('div');
            controlsDiv.className = 'flex items-center space-x-2 flex-shrink-0';

            const renameBtn = document.createElement('button');
            renameBtn.innerHTML = '✏️';
            renameBtn.title = 'Renombrar widget';
            renameBtn.className = 'text-xs hover:text-blue-600';
            renameBtn.onclick = () => {
                nameSpan.contentEditable = true;
                nameSpan.focus();
                document.execCommand('selectAll', false, null);
                
                const stopEditing = () => {
                    nameSpan.contentEditable = false;
                    const newName = nameSpan.textContent.trim();
                    if (newName) {
                        listaWidgets[index].name = newName;
                    } else {
                        nameSpan.textContent = widget.name;
                    }
                    nameSpan.removeEventListener('blur', stopEditing);
                    nameSpan.removeEventListener('keydown', handleKeydown);
                    saveWidgetsToLocalStorage();
                };
                
                const handleKeydown = (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        stopEditing();
                    } else if (e.key === 'Escape') {
                        nameSpan.textContent = widget.name;
                        stopEditing();
                    }
                };

                nameSpan.addEventListener('blur', stopEditing);
                nameSpan.addEventListener('keydown', handleKeydown);
            };

            const deleteBtn = document.createElement('button');
            deleteBtn.innerHTML = '🗑️';
            deleteBtn.title = 'Eliminar widget';
            deleteBtn.className = 'text-xs hover:text-red-600';
            deleteBtn.onclick = () => {
                listaWidgets.splice(index, 1);
                actualizarPanelWidgets();
            };

            controlsDiv.appendChild(renameBtn);
            controlsDiv.appendChild(deleteBtn);
            infoRow.appendChild(nameSpan);
            infoRow.appendChild(controlsDiv);
            li.appendChild(infoRow);
            
            const previewWrapper = document.createElement('div');
            previewWrapper.className = 'widget-preview w-full';
            const previewContent = document.createElement('div');
            previewContent.className = 'widget-preview-content';
            
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = widget.html;
            tempDiv.querySelectorAll('script').forEach(s => s.remove());
            tempDiv.querySelectorAll('[id], [data-inspector-id]').forEach(el => {
                el.removeAttribute('id');
                el.removeAttribute('data-inspector-id');
            });

            previewContent.innerHTML = tempDiv.innerHTML;
            previewWrapper.appendChild(previewContent);
            li.appendChild(previewWrapper);

            widgetItemList.appendChild(li);
        });
        saveWidgetsToLocalStorage();
    };

    const guardarWidgets = async () => {
        if (listaWidgets.length === 0) {
            showFeedback('No hay widgets para guardar', '#f97316', document.body);
            return;
        }
        const dataStr = JSON.stringify(listaWidgets, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        try {
            const fileHandle = await window.showSaveFilePicker({
                suggestedName: 'mis_widgets.json',
                types: [{ description: 'Archivos JSON', accept: { 'application/json': ['.json'] } }],
            });
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            showFeedback('Widgets guardados', '#22c55e', document.body);
        } catch (error) {
            console.log('Guardado de widgets cancelado o no soportado.', error);
        }
    };
    
    const cargarWidgets = () => {
        const fileInput = document.getElementById('widget-loader');
        fileInput.click();
        fileInput.onchange = e => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = event => {
                try {
                    const loadedWidgets = JSON.parse(event.target.result);
                    if (Array.isArray(loadedWidgets) && loadedWidgets.every(w => 'name' in w && 'html' in w)) {
                        listaWidgets = loadedWidgets;
                        actualizarPanelWidgets();
                        showFeedback('Widgets cargados correctamente', '#22c55e', document.body);
                    } else {
                        throw new Error('Formato de archivo inválido.');
                    }
                } catch (err) {
                    showFeedback('Error: El archivo no es un JSON de widgets válido.', '#ef4444', document.body);
                    console.error(err);
                }
            };
            reader.readAsText(file);
            fileInput.value = '';
        };
    };
    
    widgetItemList.addEventListener('dragstart', e => {
        if (e.target.classList.contains('widget-item')) {
            const widgetIndex = e.target.dataset.widgetIndex;
            e.dataTransfer.setData('text/html', listaWidgets[widgetIndex].html);
            e.dataTransfer.effectAllowed = 'copy';
            e.target.classList.add('dragging');
        }
    });

     widgetItemList.addEventListener('dragend', e => {
        if (e.target.classList.contains('widget-item')) {
            e.target.classList.remove('dragging');
        }
    });

    mainContentWrapper.addEventListener('dragover', e => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        mainContentWrapper.classList.add('drag-over');
    });

     mainContentWrapper.addEventListener('dragleave', () => {
        mainContentWrapper.classList.remove('drag-over');
    });

    mainContentWrapper.addEventListener('drop', e => {
        e.preventDefault();
        e.stopPropagation();
        mainContentWrapper.classList.remove('drag-over');
        
        const html = e.dataTransfer.getData('text/html');
        if (html) {
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = html;

            const fragment = document.createDocumentFragment();
            
            tempDiv.querySelectorAll('[id], [data-inspector-id]').forEach(el => {
                el.removeAttribute('id');
                el.removeAttribute('data-inspector-id');
            });
            
            while (tempDiv.firstChild) {
                fragment.appendChild(tempDiv.firstChild);
            }
            
            let dropTarget = e.target;
            if(dropTarget === mainContentWrapper || !mainContentWrapper.contains(dropTarget)){
                dropTarget = mainContentWrapper.querySelector('.container') || mainContentWrapper.firstElementChild;
            }
            
            const lastAppendedElement = fragment.lastElementChild || dropTarget;
            
            dropTarget.appendChild(fragment);
            
            saveState();
            inicializarArbol();
            showFeedback('Widget añadido', '#3b82f6', lastAppendedElement);
        }
    });

    const setupPanelControls = () => {
        document.querySelectorAll('.panel-toggle-btn').forEach(button => {
            button.addEventListener('click', (e) => {
                const panel = e.currentTarget.closest('.floating-panel');
                if (panel) {
                    panel.classList.toggle('panel-compactado');
                    e.currentTarget.textContent = panel.classList.contains('panel-compactado') ? '+' : '-';
                }
            });
        });
        document.getElementById('llm-code-view-toggle').onclick = (e) => {
            document.getElementById('llm-code-view-content').classList.toggle('hidden');
            e.target.textContent = e.target.textContent.includes('▼') ? 'Ocultar Código de Elementos ▲' : 'Ver Código de Elementos ▼';
        };
        document.getElementById('llm-variables-view-toggle').onclick = (e) => {
            document.getElementById('llm-variables-view-content').classList.toggle('hidden');
            e.target.textContent = e.target.textContent.includes('▼') ? 'Ocultar Variables de Elementos ▲' : 'Ver Variables de Elementos ▼';
        };
        document.getElementById('codigo-html-toggle').onclick = (e) => {
            const content = document.getElementById('codigo-html-pre');
            const icon = e.currentTarget.querySelector('.toggle-icon');
            content.classList.toggle('hidden');
            if (icon) {
                icon.classList.toggle('rotate-180', !content.classList.contains('hidden'));
            }
        };
        document.getElementById('codigo-variables-toggle').onclick = (e) => {
            const content = document.getElementById('codigo-variables-content');
            const icon = e.currentTarget.querySelector('.toggle-icon');
            content.classList.toggle('hidden');
            if (icon) {
                icon.classList.toggle('rotate-180', !content.classList.contains('hidden'));
            }
        };
        cerrarPanelCodigoBtn.onclick = () => panelCodigo.classList.add('hidden');
        cerrarPanelLLMBtn.onclick = () => panelLLM.classList.add('hidden');
        limpiarListaBtn.onclick = limpiarListaLLM;

        document.getElementById('export-html-button').addEventListener('click', exportarHTML);
        
        document.getElementById('save-widget-button').addEventListener('click', guardarWidgets);
        document.getElementById('load-widget-button').addEventListener('click', cargarWidgets);

    };

    const setupToggles = () => {
        const inspectorBtn = document.getElementById('toggle-inspector-btn');
        const dragBtn = document.getElementById('toggle-drag-btn'); // NUEVO
        const codeBtn = document.getElementById('toggle-code-btn');
        const qaBtn = document.getElementById('toggle-qa-btn');
        
        inspectorActivo = true;
        mostrarCodigoActivo = true;
        inspectorBtn.classList.add('active');
        codeBtn.classList.add('active');
        document.body.classList.add('inspector-activo');
        document.body.addEventListener('click', inspectorClickHandler, true);

        const toggleInspector = (activar) => {
            inspectorActivo = activar;
            inspectorBtn.classList.toggle('active', activar);
            document.body.classList.toggle('inspector-activo', activar);
            if (activar) {
                document.body.addEventListener('click', inspectorClickHandler, true);
            } else {
                document.body.removeEventListener('click', inspectorClickHandler, true);
                reiniciarInspeccionSimple();
                limpiarListaLLM();
            }
        };

        const toggleDragMode = (activar) => {
            dragModeActivo = activar;
            dragBtn.classList.toggle('active', activar);
            document.body.classList.toggle('drag-mode-activo', activar);
        };

        inspectorBtn.onclick = () => {
            if (dragModeActivo) toggleDragMode(false);
            toggleInspector(!inspectorActivo);
        };

        dragBtn.onclick = () => {
            if (inspectorActivo) toggleInspector(false);
            toggleDragMode(!dragModeActivo);
        };
        
        codeBtn.onclick = () => {
            mostrarCodigoActivo = !mostrarCodigoActivo;
            codeBtn.classList.toggle('active', mostrarCodigoActivo);
            if (!mostrarCodigoActivo) {
                panelCodigo.classList.add('hidden');
            } else if (elementoInspeccionado) {
                mostrarCodigoEnPanel(elementoInspeccionado);
            }
        };
        
        qaBtn.onclick = () => {
            const panelQA = document.getElementById('panel-qa');
            const isHidden = panelQA.classList.toggle('hidden');
            qaBtn.classList.toggle('active', !isHidden);
            if (!isHidden) {
                populateQAPanelChecklist();
            }
        };
    };
    
    const setupTreeDragAndDrop = () => {
        let draggedNode = null;

        treeViewRoot.addEventListener('dragstart', e => {
            draggedNode = e.target.closest('li');
            if (!draggedNode) return;
            e.dataTransfer.setData('text/plain', draggedNode.dataset.inspectorId);
            e.dataTransfer.effectAllowed = 'move';
            setTimeout(() => draggedNode.classList.add('dragging-tree-node'), 0);
        });

        treeViewRoot.addEventListener('dragend', e => {
            if (!draggedNode) return;
            draggedNode.classList.remove('dragging-tree-node');
            document.querySelectorAll('.drop-indicator-before, .drop-indicator-after').forEach(el => {
                el.classList.remove('drop-indicator-before', 'drop-indicator-after');
            });
            draggedNode = null;
        });

        treeViewRoot.addEventListener('dragover', e => {
            e.preventDefault();
            if (!draggedNode) return;

            const dropTarget = e.target.closest('li');
            if (dropTarget && dropTarget !== draggedNode) {
                 document.querySelectorAll('.drop-indicator-before, .drop-indicator-after').forEach(el => {
                    el.classList.remove('drop-indicator-before', 'drop-indicator-after');
                });
                
                const rect = dropTarget.getBoundingClientRect();
                if (e.clientY < rect.top + rect.height / 2) {
                    dropTarget.classList.add('drop-indicator-before');
                } else {
                    dropTarget.classList.add('drop-indicator-after');
                }
            }
        });
        
        treeViewRoot.addEventListener('dragleave', e => {
             const relatedTarget = e.relatedTarget;
             if (!e.currentTarget.contains(relatedTarget)) {
                document.querySelectorAll('.drop-indicator-before, .drop-indicator-after').forEach(el => {
                    el.classList.remove('drop-indicator-before', 'drop-indicator-after');
                });
             }
        });

        treeViewRoot.addEventListener('drop', e => {
            e.preventDefault();
            if (!draggedNode) return;

            const dropTargetLi = e.target.closest('li');
            if (!dropTargetLi || dropTargetLi === draggedNode) return;

            const draggedId = e.dataTransfer.getData('text/plain');
            const targetId = dropTargetLi.dataset.inspectorId;
            const draggedEl = document.querySelector(`[data-inspector-id="${draggedId}"]`);
            const targetEl = document.querySelector(`[data-inspector-id="${targetId}"]`);

            if (draggedEl && targetEl && draggedEl !== targetEl) {
                if (dropTargetLi.classList.contains('drop-indicator-before')) {
                    targetEl.parentNode.insertBefore(draggedEl, targetEl);
                } else {
                    targetEl.parentNode.insertBefore(draggedEl, targetEl.nextSibling);
                }
                saveState();
                inicializarArbol();
            }
            
            dropTargetLi.classList.remove('drop-indicator-before', 'drop-indicator-after');
        });
    };

    const setupLiveTextEditor = () => {
        mainContentWrapper.addEventListener('dblclick', e => {
            if (!inspectorActivo) return;

            const target = e.target;
            const isTextElement = ['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'A', 'SPAN', 'STRONG', 'EM', 'BUTTON'].includes(target.tagName);
            
            if (isTextElement) {
                reiniciarInspeccionSimple();
                target.classList.add('is-editing');
                target.contentEditable = true;
                target.focus();
                
                let originalHTML = target.innerHTML;

                const stopEditing = (saveChanges) => {
                    target.contentEditable = false;
                    target.classList.remove('is-editing');
                    target.removeEventListener('blur', onBlur);
                    target.removeEventListener('keydown', onKeydown);
                    if (saveChanges) {
                        saveState();
                    } else {
                        target.innerHTML = originalHTML;
                    }
                };

                const onBlur = () => stopEditing(true);
                const onKeydown = (ev) => {
                    if (ev.key === 'Enter' && !ev.shiftKey) {
                        ev.preventDefault();
                        stopEditing(true);
                    } else if (ev.key === 'Escape') {
                        stopEditing(false);
                    }
                };

                target.addEventListener('blur', onBlur);
                target.addEventListener('keydown', onKeydown);
            }
        });
    };

    // --- INICIO: LÓGICA DE ARRASTRE VISUAL (NUEVO) ---
    const setupVisualDragAndDrop = () => {
        let draggedElement = null;
        let dropTarget = null;
        let dropPosition = null; // 'top', 'bottom', or 'inside'

        const onDragStart = (e) => {
            if (!dragModeActivo) return;
            
            const target = e.target.closest('*:not(.floating-panel):not(body):not(html)');
            if (!target || !mainContentWrapper.contains(target) || target === mainContentWrapper) return;
            
            e.preventDefault();
            draggedElement = target;
            draggedElement.classList.add('is-dragging');
            
            document.addEventListener('mousemove', onDragMove);
            document.addEventListener('mouseup', onDragEnd, { once: true });
        };

        const onDragMove = (e) => {
            if (!draggedElement) return;
            e.preventDefault();

            // Ocultar temporalmente para encontrar el elemento debajo
            draggedElement.style.pointerEvents = 'none';
            let elementUnderMouse = document.elementFromPoint(e.clientX, e.clientY);
            draggedElement.style.pointerEvents = 'auto';

            if (!elementUnderMouse || !mainContentWrapper.contains(elementUnderMouse)) {
                elementUnderMouse = mainContentWrapper;
            }

            if (elementUnderMouse.closest('.floating-panel')) return;

            const newDropTarget = elementUnderMouse;

            // Limpiar indicador anterior si el objetivo cambió
            if (dropTarget && dropTarget !== newDropTarget) {
                dropTarget.classList.remove('drop-indicator-top', 'drop-indicator-bottom', 'drop-indicator-inside');
            }
            
            dropTarget = newDropTarget;

            if (dropTarget === draggedElement) return;

            const rect = dropTarget.getBoundingClientRect();
            const y = e.clientY - rect.top;
            const height = rect.height;

            // Determinar la posición de inserción
            let newDropPosition = null;
            if (y < height * 0.25) {
                newDropPosition = 'top';
            } else if (y > height * 0.75) {
                newDropPosition = 'bottom';
            } else {
                newDropPosition = 'inside';
            }

            // Actualizar indicadores visuales
            if (newDropPosition !== dropPosition) {
                dropTarget.classList.remove('drop-indicator-top', 'drop-indicator-bottom', 'drop-indicator-inside');
                dropPosition = newDropPosition;
                dropTarget.classList.add(`drop-indicator-${dropPosition}`);
            }
        };

        const onDragEnd = (e) => {
            document.removeEventListener('mousemove', onDragMove);

            if (draggedElement) {
                draggedElement.classList.remove('is-dragging');
            }

            if (dropTarget) {
                dropTarget.classList.remove('drop-indicator-top', 'drop-indicator-bottom', 'drop-indicator-inside');
                
                if (draggedElement && dropPosition) {
                    switch (dropPosition) {
                        case 'top':
                            dropTarget.parentElement.insertBefore(draggedElement, dropTarget);
                            break;
                        case 'bottom':
                            dropTarget.parentElement.insertBefore(draggedElement, dropTarget.nextSibling);
                            break;
                        case 'inside':
                            if(!draggedElement.contains(dropTarget)) {
                               dropTarget.appendChild(draggedElement);
                            }
                            break;
                    }
                    saveState();
                    inicializarArbol();
                }
            }

            // Limpieza final
            draggedElement = null;
            dropTarget = null;
            dropPosition = null;
        };

        mainContentWrapper.addEventListener('mousedown', onDragStart);
    };
    // --- FIN: LÓGICA DE ARRASTRE VISUAL ---

    let scrollTimeout;
    window.addEventListener('scroll', () => {
        if (elementoInspeccionado) {
            ocultarResizer();
            clearTimeout(scrollTimeout);
            scrollTimeout = setTimeout(() => {
                mostrarResizer(elementoInspeccionado);
            }, 150);
        }
    }, true);
    
    const setupShortcuts = () => {
        window.addEventListener('keydown', e => {
            const isTyping = e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable;
            if (isTyping) return;

            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                undo();
                showFeedback('Deshacer', '#f59e0b', document.body);
            } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
                e.preventDefault();
                redo();
                showFeedback('Rehacer', '#84cc16', document.body);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                reiniciarInspeccionSimple();
            } else if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                if (elementoInspeccionado && elementoInspeccionado !== mainContentWrapper) {
                    elementoInspeccionado.remove();
                    showFeedback('Eliminado', '#ef4444');
                    reiniciarInspeccionSimple();
                    saveState();
                    inicializarArbol();
                }
            } else if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                switch (e.key.toLowerCase()) {
                    case 'c':
                        if (elementoInspeccionado) {
                            elementoCopiado = elementoInspeccionado.cloneNode(true);
                            
                            const computedStyle = window.getComputedStyle(elementoInspeccionado);
                            const propertiesToCopy = [
                                'display', 'position', 'top', 'right', 'bottom', 'left', 'float', 'clear', 'z-index',
                                'color', 'background-color', 'background-image', 'background-blend-mode',
                                'margin', 'padding', 'border', 'border-radius',
                                'font-family', 'font-size', 'font-weight', 'font-style', 'text-align', 'line-height', 'letter-spacing', 'text-decoration', 'text-transform',
                                'box-shadow', 'text-shadow', 'opacity', 'transform', 'transition', 'filter',
                                'flex-direction', 'justify-content', 'align-items', 'gap', 'flex-wrap',
                                'cursor', 'overflow'
                            ];
                            
                            let styleString = '';
                            for (const prop of propertiesToCopy) {
                                const value = computedStyle.getPropertyValue(prop);
                                if (value && value !== 'normal' && value !== 'auto' && value !== '0px') {
                                   styleString += `${prop}: ${value}; `;
                                }
                            }
                            estilosCopiados = styleString.trim();

                            showFeedback('Copiado');
                        }
                        break;
                    case 'd':
                        if (elementoInspeccionado && elementoInspeccionado !== mainContentWrapper) {
                            const duplicate = elementoInspeccionado.cloneNode(true);
                            elementoInspeccionado.after(duplicate);
                            saveState();
                            inicializarArbol();
                            duplicate.click();
                            showFeedback('Duplicado');
                        }
                        break;
                    case 'v':
                        if (elementoCopiado && elementoInspeccionado) {
                            const elementToPaste = elementoCopiado.cloneNode(true);
                            if (e.shiftKey) {
                                elementoInspeccionado.after(elementToPaste);
                                showFeedback('Pegado como hermano');
                            } else {
                                elementoInspeccionado.appendChild(elementToPaste);
                                showFeedback('Pegado como hijo');
                            }
                            saveState();
                            inicializarArbol();
                            elementToPaste.click();
                        }
                        break;
                    case 'b':
                        if (estilosCopiados !== null && elementoInspeccionado) {
                            elementoInspeccionado.style.cssText = estilosCopiados;
                            mostrarCodigoEnPanel(elementoInspeccionado);
                            saveState();
                            showFeedback('Estilos Pegados');
                        }
                        break;
                    case 'g':
                        if (elementoInspeccionado && elementoInspeccionado.parentElement) {
                            const wrapper = document.createElement('div');
                            elementoInspeccionado.before(wrapper);
                            wrapper.appendChild(elementoInspeccionado);
                            saveState();
                            inicializarArbol();
                            wrapper.click();
                            showFeedback('Elemento Agrupado');
                        }
                        break;
                    case 'q':
                        if (elementoInspeccionado) {
                            const widgetName = `Widget ${listaWidgets.length + 1} (${elementoInspeccionado.tagName.toLowerCase()})`;
                            listaWidgets.push({
                                name: widgetName.trim(),
                                html: elementoInspeccionado.outerHTML
                            });
                            actualizarPanelWidgets();
                            showFeedback(`Guardado como "${widgetName}"!`);
                        } else {
                            showFeedback('Selecciona un elemento primero', '#f97316', document.body);
                        }
                        break;
                }
            } else if (e.key === 'ArrowUp' && e.altKey) {
                e.preventDefault();
                if (elementoInspeccionado?.parentElement && elementoInspeccionado.parentElement !== mainContentWrapper && elementoInspeccionado.parentElement !== document.body) {
                    elementoInspeccionado.parentElement.click();
                }
            }
        });
    };

    /**
     * Scopes a CSS string to a specific selector.
     * Rewrites rules to only apply inside the element with the scope selector.
     * @param {string} cssString - The CSS to rewrite.
     * @param {string} scopeSelector - The class selector to scope to (e.g., '.widget-scope-xyz').
     * @returns {string} The scoped CSS.
     */
    const scopeCss = (cssString, scopeSelector) => {
        if (!cssString || !scopeSelector) return cssString;

        // This regex finds selector blocks before a '{'
        // It handles selectors at the start of the file or after a '}'
        const ruleRegex = /((?:^|}|@media[^{]+{\s*|@keyframes[^{]+{\s*)[^@{}]*)(?=\s*\{)/g;

        return cssString.replace(ruleRegex, (match, selectorBlock) => {
            // Do not modify selectors inside @keyframes
            if (selectorBlock.includes('@keyframes')) {
                return selectorBlock;
            }
            
            const scopedSelectors = selectorBlock
                .split(',') // Handle grouped selectors like 'h1, .card'
                .map(selector => {
                    const trimmedSelector = selector.trim();
                    if (trimmedSelector) {
                        // If the selector is :root, replace it directly with our scope
                        // This allows widget CSS variables to work correctly
                        if (trimmedSelector === ':root') {
                            return scopeSelector;
                        }
                        // Otherwise, prefix it
                        return `${scopeSelector} ${trimmedSelector}`;
                    }
                    return '';
                })
                .join(', ');

            return scopedSelectors;
        });
    };

    const setupWidgetImporter = () => {
        const modal = document.getElementById('import-widget-modal');
        const openBtn = document.getElementById('import-widget-button');
        const cancelBtn = document.getElementById('cancel-import-btn');
        const saveBtn = document.getElementById('save-import-btn');
        const nameInput = document.getElementById('widget-name-input');
        const htmlInput = document.getElementById('widget-html-input');
        const cssInput = document.getElementById('widget-css-input');

        const showModal = () => modal.classList.replace('hidden', 'flex');
        const hideModal = () => {
            modal.classList.replace('flex', 'hidden');
            nameInput.value = '';
            htmlInput.value = '';
            cssInput.value = '';
        };
        
        openBtn.onclick = showModal;
        cancelBtn.onclick = hideModal;
        modal.onclick = (e) => {
            if (e.target === modal) {
                hideModal();
            }
        };

        saveBtn.onclick = () => {
            const name = nameInput.value.trim();
            const html = htmlInput.value.trim();
            const css = cssInput.value.trim();

            if (!name || !html) {
                showFeedback('El nombre y el HTML son obligatorios.', '#ef4444', document.body);
                return;
            }
            
            // 1. Generate a unique scope class for this widget.
            const scopeClassName = `widget-scope-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
            
            // 2. Rewrite the CSS to use the scope class.
            const scopedCss = scopeCss(css, `.${scopeClassName}`);

            // 3. Wrap the user's HTML in a div with the scope class
            //    and combine it with the scoped CSS into a single string.
            const finalHtml = `
                <style>
                    ${scopedCss}
                </style>
                <div class="${scopeClassName}">
                    ${html}
                </div>
            `;

            // 4. Save the complete, self-contained widget.
            listaWidgets.push({
                name: name,
                html: finalHtml
            });
            
            actualizarPanelWidgets();
            showFeedback(`Widget "${name}" importado con éxito!`, '#22c55e', document.body);
            hideModal();
        };
    };
    
    // --- INICIO: LÓGICA DE VARIABLES GLOBALES ---
    let globalVariables = [];
    const addGlobalVarBtn = document.getElementById('add-global-var-btn');
    const globalVarsList = document.getElementById('global-vars-list');
    const globalVarsStyleTag = document.getElementById('global-vars-style-tag');

    const applyGlobalVariables = () => {
        const root = document.documentElement;
        const cssText = globalVariables.map(v => {
            let value = v.value;
            if (v.unit) {
                value += v.unit;
            }
            const varName = `--${v.name.replace(/^-+/, '')}`;
            root.style.setProperty(varName, value);
            return `    ${varName}: ${value};`;
        }).join('\n');
        globalVarsStyleTag.innerHTML = `:root {\n${cssText}\n}`;
        
        // Actualizar elementos vinculados con variables de texto
        const rootStyles = getComputedStyle(root);
        document.querySelectorAll('[data-text-variable]').forEach(el => {
            const varName = el.dataset.textVariable;
            const textNode = Array.from(el.childNodes).find(node => node.nodeType === Node.TEXT_NODE && node.nodeValue.trim());
            if (textNode) {
                textNode.nodeValue = rootStyles.getPropertyValue(varName).trim().replace(/"/g, '');
            }
        });
        // When global vars change, the inspected element panel needs to refresh
        if (elementoInspeccionado) {
            mostrarCodigoEnPanel(elementoInspeccionado);
        }
    };

    const createGlobalVarUI = (variable, index) => {
        const varRow = document.createElement('div');
        varRow.className = 'p-1 border rounded bg-white flex items-center  text-xs';

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.value = variable.name.replace(/^-+/, '');
        nameInput.placeholder = 'variable-name';
        nameInput.className = 'p-1 border rounded font-mono text-xs w-24 bg-white flex-shrink-0';
        nameInput.onchange = (e) => {
            let cleanName = e.target.value.replace(/^-+/, '').trim();
            if (cleanName) {
                variable.name = cleanName;
                e.target.value = cleanName;
                applyGlobalVariables();
            } else {
                    e.target.value = variable.name;
            }
        };
        
        const typeSelect = document.createElement('select');
        typeSelect.className = 'p-1 border rounded text-xs bg-white flex-shrink-0 w-20';
        ['Color', 'Medida', 'Número', 'Texto', 'Boolean', 'Porcentaje', 'Grados', 'Rango', 'Decimal'].forEach(opt => typeSelect.add(new Option(opt, opt)));
        typeSelect.value = variable.type;
        typeSelect.onchange = (e) => {
            variable.type = e.target.value;
            switch(variable.type) {
                case 'Color':
                    variable.value = 'rgba(82,82,82,1)';
                    variable.unit = '';
                    break;
                case 'Medida':
                    variable.value = '10';
                    variable.unit = 'px';
                    break;
                case 'Número':
                    variable.value = '1';
                    variable.unit = '';
                    break;
                case 'Boolean':
                    variable.value = 'verdadero';
                    variable.unit = '';
                    break;
                case 'Porcentaje':
                    variable.value = '50';
                    variable.unit = '%';
                    break;
                case 'Grados':
                    variable.value = '90';
                    variable.unit = 'deg';
                    break;
                     case 'Rango':
                    variable.value = '0.5';
                    variable.unit = '';
                    break;
                     case 'Decimal':
                    variable.value = '0.5';
                    variable.unit = '';
                    break;
                case 'Texto':
                default:
                    variable.value = 'valor';
                    variable.unit = '';
                    break;
            }
            const newVarRow = createGlobalVarUI(variable, index);
            varRow.replaceWith(newVarRow);
            applyGlobalVariables();
        };

        const valueInputContainer = document.createElement('div');
        valueInputContainer.className = 'flex-grow flex items-center  min-w-0';

        if (variable.type === 'Texto') {
            const input = document.createElement('input');
            input.type = 'text';
            input.value = variable.value;
            input.className = 'w-full p-1 border rounded text-xs bg-white';
            input.oninput = (e) => { variable.value = e.target.value; applyGlobalVariables(); };
            valueInputContainer.appendChild(input);

        } else if (variable.type === 'Número') {
            const input = document.createElement('input');
            input.type = 'number';
            input.value = variable.value;
            input.className = 'w-full p-1 border rounded text-xs bg-white';
            input.oninput = (e) => { variable.value = e.target.value; applyGlobalVariables(); };
            valueInputContainer.appendChild(input);

        } else if (variable.type === 'Medida') {
            const input = document.createElement('input');
            input.type = 'number';
            input.value = variable.value;
            input.className = 'w-full p-1';
            input.oninput = (e) => { variable.value = e.target.value; applyGlobalVariables(); };
            valueInputContainer.appendChild(input);

            const unitSelect = document.createElement('select');
            unitSelect.className = 'p-1 border rounded text-xs bg-white flex-shrink-0';
            ['px', 'em', 'rem', '%', 'vw', 'vh', 's', 'deg', ''].forEach(opt => unitSelect.add(new Option(opt, opt)));
            unitSelect.value = variable.unit;
            unitSelect.onchange = (e) => { variable.unit = e.target.value; applyGlobalVariables(); };
            valueInputContainer.appendChild(unitSelect);

        } else if (variable.type === 'Boolean') {
            const select = document.createElement('select');
            select.className = 'w-full p-1 border rounded text-xs bg-white';
            ['verdadero', 'falso'].forEach(opt => select.add(new Option(opt, opt)));
            select.value = variable.value;
            select.onchange = (e) => {
                variable.value = e.target.value;
                applyGlobalVariables();
            };
            valueInputContainer.appendChild(select);
        
        } else if (variable.type === 'Color') {
            const parsed = parseColor(variable.value);
            
            const colorInput = document.createElement('input');
            colorInput.type = 'color';
            colorInput.value = rgbaToHex(parsed);
            colorInput.className = 'w-5 h-5 p-0 border rounded cursor-pointer bg-white flex-shrink-0';

            const alphaSlider = document.createElement('input');
            alphaSlider.type = 'range';
            alphaSlider.min = 0; alphaSlider.max = 100;
            alphaSlider.value = Math.round(parsed.a * 100);
            alphaSlider.className = 'flex-grow w-full';
            
            const handleUpdate = () => {
                const hex = colorInput.value;
                const r = parseInt(hex.slice(1, 3), 16);
                const g = parseInt(hex.slice(3, 5), 16);
                const b = parseInt(hex.slice(5, 7), 16);
                const a = alphaSlider.value / 100;
                variable.value = `rgba(${r},${g},${b},${a})`;
                applyGlobalVariables();
            };
            
            colorInput.oninput = handleUpdate;
            alphaSlider.oninput = handleUpdate;

            valueInputContainer.append(colorInput, alphaSlider);
        } else if (variable.type === 'Porcentaje' || variable.type === 'Grados' || variable.type === 'Rango' || variable.type === 'Decimal') {
            const options = {
                'Porcentaje': { min: 0, max: 100, step: 1, unitLabel: '%' },
                'Grados': { min: 0, max: 360, step: 1, unitLabel: '°' },
                'Rango': { min: 0, max: 1, step: 0.01, unitLabel: '' },
                'Decimal': { min: -1000, max: 1000, step: 0.1, unitLabel: '' }
            };
            const config = options[variable.type];

            const slider = document.createElement('input');
            slider.type = 'range';
            slider.min = config.min;
            slider.max = config.max;
            slider.step = config.step;
            slider.value = variable.value;
            slider.className = 'flex-grow w-full';

            const numberInput = document.createElement('input');
            numberInput.type = 'number';
            numberInput.min = config.min;
            numberInput.max = config.max;
            numberInput.step = config.step;
            numberInput.value = variable.value;
            numberInput.className = 'w-16 p-1 border rounded text-xs bg-white text-center';

            const syncAndUpdate = (newValue) => {
                variable.value = newValue;
                slider.value = newValue;
                numberInput.value = newValue;
                applyGlobalVariables();
            };

            slider.oninput = (e) => syncAndUpdate(e.target.value);
            numberInput.oninput = (e) => syncAndUpdate(e.target.value);
            
            valueInputContainer.append(slider, numberInput);

            if (config.unitLabel) {
                const unitLabelEl = document.createElement('span');
                unitLabelEl.textContent = config.unitLabel;
                unitLabelEl.className = 'text-xs text-gray-500 pr-2';
                valueInputContainer.appendChild(unitLabelEl);
            }
        }
        
        const deleteBtn = document.createElement('button');
        deleteBtn.textContent = '×';
        deleteBtn.title = 'Eliminar variable';
        deleteBtn.className = 'px-2 py-1 text-gray-400 hover:text-red-500 hover:bg-red-100 rounded flex-shrink-0';
        deleteBtn.onclick = () => {
            globalVariables.splice(index, 1);
            renderGlobalVariables();
            applyGlobalVariables();
        };
        
        varRow.append(nameInput, typeSelect, valueInputContainer, deleteBtn);
        return varRow;
    }

    const renderGlobalVariables = () => {
        globalVarsList.innerHTML = '';
        if (globalVariables.length === 0) {
            globalVarsList.innerHTML = '<p class="text-xs text-center text-gray-400 italic">No hay variables definidas.</p>';
            return;
        }

        globalVariables.forEach((variable, index) => {
            const varRow = createGlobalVarUI(variable, index);
            globalVarsList.appendChild(varRow);
        });
    };

    addGlobalVarBtn.addEventListener('click', () => {
        globalVariables.push({
            name: `variable-${globalVariables.length + 1}`,
            type: 'Color',
            value: '#4a90e2',
            unit: ''
        });
        renderGlobalVariables();
        applyGlobalVariables();
    });

    // --- INICIO: LÓGICA DEL PANEL DE QA ---
    let listaTestsQA = [];
    let sessionNotesQA = '';
    let testActualIndex = -1;
    let elementoQAHighlight = null;
    let qaManualAddModeActive = false;

    const panelChecklist = document.getElementById('qa-panel-checklist');

    const populateQAPanelChecklist = () => {
        panelChecklist.innerHTML = '';
        const panels = document.querySelectorAll('.floating-panel');
        panels.forEach(panel => {
            if (panel.id === 'panel-qa') return; // Don't list the QA panel itself

            const panelTitle = panel.querySelector('.panel-header h3')?.textContent || panel.id;
            
            const wrapper = document.createElement('div');
            wrapper.className = 'flex items-center';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.id = `qa-check-${panel.id}`;
            checkbox.value = panel.id;
            checkbox.checked = true;
            checkbox.className = 'mr-2';

            const label = document.createElement('label');
            label.htmlFor = `qa-check-${panel.id}`;
            label.textContent = panelTitle;
            label.className = 'text-xs text-gray-700 truncate';

            wrapper.appendChild(checkbox);
            wrapper.appendChild(label);
            panelChecklist.appendChild(wrapper);
        });
    };

    const setupQAPanel = () => {
        const generateBtn = document.getElementById('qa-generate-btn');
        const manualAddBtn = document.getElementById('qa-manual-add-btn');
        const testList = document.getElementById('qa-test-list');
        const activeTestView = document.getElementById('qa-active-test-view');
        const activeTestTitle = document.getElementById('qa-active-test-title');
        const passBtn = document.getElementById('qa-pass-btn');
        const failBtn = document.getElementById('qa-fail-btn');
        const pendingBtn = document.getElementById('qa-pending-btn');
        const notesInput = document.getElementById('qa-notes-input');
        const sessionNotesInput = document.getElementById('qa-session-notes');
        const prevBtn = document.getElementById('qa-prev-btn');
        const nextBtn = document.getElementById('qa-next-btn');
        const togglePanelsBtn = document.getElementById('qa-toggle-panels-btn');

        togglePanelsBtn.onclick = () => {
            const checkboxes = panelChecklist.querySelectorAll('input[type="checkbox"]');
            const shouldCheck = checkboxes.length > 0 && !checkboxes[0].checked;
            checkboxes.forEach(cb => cb.checked = shouldCheck);
        };

        const generarSelectorUnico = (el) => {
            if (el.id) {
                let cleanId = el.id.replace(/[^a-zA-Z0-9_-]/g, '');
                if (cleanId && isNaN(parseInt(cleanId.charAt(0)))) {
                     return `#${cleanId}`;
                }
            }
            if (el.dataset.inspectorId) {
                return `[data-inspector-id="${el.dataset.inspectorId}"]`;
            }
            
            let path = '';
            let currentEl = el;
            while (currentEl && currentEl.parentElement && currentEl !== document.body) {
                let selector = currentEl.tagName.toLowerCase();
                const siblings = Array.from(currentEl.parentElement.children);
                const sameTagSiblings = siblings.filter(e => e.tagName === currentEl.tagName);
                if (sameTagSiblings.length > 1) {
                    const index = sameTagSiblings.indexOf(currentEl) + 1;
                    selector += `:nth-of-type(${index})`;
                }
                path = selector + (path ? ' > ' + path : '');
                currentEl = currentEl.parentElement;
            }
            return path; 
        };
        
        const generarTestsDesdeSeleccion = () => {
            listaTestsQA = [];
            testActualIndex = -1;
            if (elementoQAHighlight) elementoQAHighlight.classList.remove('elemento-qa-highlight');
            activeTestView.classList.add('hidden');

            const selectedPanels = Array.from(panelChecklist.querySelectorAll('input:checked')).map(cb => cb.value);
            if (selectedPanels.length === 0) {
                showFeedback('Selecciona al menos un panel para generar pruebas.', '#f97316');
                testList.innerHTML = '<li class="text-xs text-center text-gray-400 italic p-2">Selecciona paneles y haz clic en "Generar".</li>';
                return;
            }

            const interactiveSelector = 'button, a, input, select, textarea';
            const panelSelectors = selectedPanels.map(id => `#${id} ${interactiveSelector}`);
            
            const elementsToTest = document.querySelectorAll(panelSelectors.join(', '));

            elementsToTest.forEach((el, index) => {
                const titlesToIgnore = ['Cerrar', 'Compactar/Expandir'];
                if (titlesToIgnore.includes(el.title) || el.classList.contains('panel-toggle-btn') || el.closest('#widget-item-list')) return;

                let testName = el.title || el.textContent.trim().substring(0, 25) || el.placeholder || el.name || el.tagName + (index + 1);
                
                if (!testName.trim() && el.id) {
                    const label = document.querySelector(`label[for="${el.id}"]`);
                    if(label) testName = label.textContent.replace(':', '').trim();
                }
                 if (!testName.trim()) {
                    const parent = el.closest('div');
                    const label = parent ? parent.querySelector('label, .text-xs.font-bold') : null;
                    if (label) testName = label.textContent.replace(':', '').trim();
                }

                const panel = el.closest('.floating-panel');
                const panelTitle = panel ? panel.querySelector('.panel-header h3')?.textContent.trim() : 'Sin Panel';

                listaTestsQA.push({
                    id: `test-${Date.now()}-${index}`,
                    name: `${panelTitle} > "${testName || 'Elemento sin nombre'}"`,
                    targetSelector: generarSelectorUnico(el),
                    instructions: `Interactúa con el elemento para verificar su funcionalidad (click, hover, escritura, etc.).`,
                    status: 'pending',
                    notes: ''
                });
            });

            renderizarListaTests();
        };

        generateBtn.onclick = generarTestsDesdeSeleccion;

        const manualAddClickHandler = (e) => {
            if (!qaManualAddModeActive) return;
            
            e.preventDefault();
            e.stopPropagation();

            const target = e.target;
            const panel = target.closest('.floating-panel');
            const panelTitle = panel ? panel.querySelector('.panel-header h3')?.textContent.trim() : 'Página Principal';
            
            const newTest = {
                id: `test-manual-${Date.now()}`,
                name: `Manual: ${panelTitle} > <${target.tagName.toLowerCase()}>`,
                targetSelector: generarSelectorUnico(target),
                instructions: 'Verificar la funcionalidad de este elemento añadido manualmente.',
                status: 'pending',
                notes: ''
            };
            listaTestsQA.push(newTest);
            renderizarListaTests();
            showFeedback('Elemento añadido a la lista de QA', '#8b5cf6');

            // Deactivate mode
            qaManualAddModeActive = false;
            document.body.classList.remove('qa-manual-add-active');
            document.removeEventListener('click', manualAddClickHandler, true);
        };

        manualAddBtn.onclick = () => {
            qaManualAddModeActive = !qaManualAddModeActive;
            if (qaManualAddModeActive) {
                document.body.classList.add('qa-manual-add-active');
                showFeedback('Modo Añadir Manual: Haz clic en un elemento', '#8b5cf6', document.body);
                document.addEventListener('click', manualAddClickHandler, true);
            } else {
                document.body.classList.remove('qa-manual-add-active');
                document.removeEventListener('click', manualAddClickHandler, true);
            }
        };

        const renderizarListaTests = (filter = 'all') => {
            testList.innerHTML = '';
            const statusIcons = { pending: '⚪', pass: '✅', fail: '❌' };
            
            document.querySelector('.qa-filter-btn.active').classList.remove('active');
            document.querySelector(`.qa-filter-btn[data-filter="${filter}"]`).classList.add('active');
            
            const filteredTests = listaTestsQA.filter(test => filter === 'all' || test.status === filter);

            if (filteredTests.length === 0) {
                testList.innerHTML = '<li class="text-xs text-center text-gray-400 italic p-2">No hay pruebas que coincidan.</li>';
            }

            filteredTests.forEach((test) => {
                const li = document.createElement('li');
                li.className = 'p-1.5 rounded hover:bg-gray-200 cursor-pointer flex items-center text-xs';
                li.dataset.testId = test.id;
                
                li.innerHTML = `<span class="mr-2">${statusIcons[test.status]}</span> <span class="truncate">${test.name}</span>`;
                if (test.status === 'fail') li.classList.add('text-red-600', 'font-semibold');
                if (test.status === 'pass') li.classList.add('text-green-600');
                
                const currentTest = listaTestsQA[testActualIndex];
                if(currentTest && test.id === currentTest.id) li.classList.add('bg-indigo-100');
                
                testList.appendChild(li);
            });
        };

        const mostrarTestActivo = (index) => {
            if (elementoQAHighlight) elementoQAHighlight.classList.remove('elemento-qa-highlight');
            
            testActualIndex = index;
            renderizarListaTests(document.querySelector('.qa-filter-btn.active').dataset.filter);

            if (testActualIndex < 0 || testActualIndex >= listaTestsQA.length) {
                activeTestView.classList.add('hidden');
                return;
            }

            const test = listaTestsQA[testActualIndex];
            let targetElement;
            try {
                targetElement = document.querySelector(test.targetSelector);
            } catch (e) {
                console.error("Selector inválido para el test:", test.name, test.targetSelector);
                targetElement = null;
            }
            
            if (targetElement) {
                targetElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                targetElement.classList.add('elemento-qa-highlight');
                elementoQAHighlight = targetElement;
            } else {
                showFeedback(`No se encontró el elemento para "${test.name}"`, '#ef4444', document.body);
            }

            activeTestTitle.textContent = test.name;
            document.getElementById('qa-active-test-instructions').textContent = test.instructions;
            notesInput.value = test.notes;
            notesInput.classList.toggle('hidden', test.status !== 'fail');
            activeTestView.classList.remove('hidden');
        };

        testList.addEventListener('click', (e) => {
            const li = e.target.closest('li');
            if (li && li.dataset.testId) {
                const testIndex = listaTestsQA.findIndex(t => t.id === li.dataset.testId);
                if (testIndex > -1) {
                    mostrarTestActivo(testIndex);
                }
            }
        });

        const updateTestStatus = (status) => {
            if (testActualIndex > -1) {
                listaTestsQA[testActualIndex].status = status;
                if(status !== 'fail') listaTestsQA[testActualIndex].notes = '';
                
                notesInput.classList.toggle('hidden', status !== 'fail');
                
                const currentFilter = document.querySelector('.qa-filter-btn.active').dataset.filter;
                renderizarListaTests(currentFilter);
                
                if(status === 'fail') {
                     notesInput.focus();
                } else {
                    mostrarTestActivo(testActualIndex + 1);
                }
            }
        }
        
        passBtn.onclick = () => updateTestStatus('pass');
        failBtn.onclick = () => updateTestStatus('fail');
        pendingBtn.onclick = () => updateTestStatus('pending');
        
        prevBtn.onclick = () => { if (testActualIndex > 0) mostrarTestActivo(testActualIndex - 1); };
        nextBtn.onclick = () => { if (testActualIndex < listaTestsQA.length - 1) mostrarTestActivo(testActualIndex + 1); };

        notesInput.onchange = () => {
            if (testActualIndex > -1) {
                listaTestsQA[testActualIndex].notes = notesInput.value;
            }
        };
        
        document.querySelectorAll('.qa-filter-btn').forEach(btn => {
            btn.onclick = () => {
                renderizarListaTests(btn.dataset.filter);
            };
        });
        
        document.getElementById('qa-save-btn').onclick = () => {
            const sessionData = {
                notes: sessionNotesInput.value,
                tests: listaTestsQA
            };

            if (sessionData.tests.length === 0 && !sessionData.notes.trim()) {
                showFeedback('No hay sesión de QA para guardar.', '#f97316', document.body);
                return;
            }

            const dataStr = JSON.stringify(sessionData, null, 2);
            const blob = new Blob([dataStr], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `sesion_qa_${new Date().toISOString().slice(0,10)}.json`;
            a.click();
            URL.revokeObjectURL(a.href);
            showFeedback('Sesión de QA guardada', '#22c55e', document.body);
        };

        document.getElementById('qa-load-btn').onclick = () => {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            input.onchange = e => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = event => {
                    try {
                        const loadedData = JSON.parse(event.target.result);
                        
                        // Backward compatibility for old array format
                        if (Array.isArray(loadedData)) {
                            listaTestsQA = loadedData;
                            sessionNotesInput.value = '';
                        } else if (typeof loadedData === 'object' && loadedData !== null && 'tests' in loadedData) {
                            listaTestsQA = loadedData.tests || [];
                            sessionNotesInput.value = loadedData.notes || '';
                        } else {
                            throw new Error("Formato de archivo inválido.");
                        }

                        populateQAPanelChecklist();
                        renderizarListaTests();
                        document.getElementById('panel-qa').classList.remove('hidden');
                        showFeedback('Sesión de QA cargada', '#3b82f6', document.body);
                    } catch (err) {
                        showFeedback('Error: Archivo de sesión no válido.', '#ef4444', document.body);
                    }
                };
                reader.readAsText(file);
            };
            input.click();
        };
        
        makeDraggable(document.getElementById('panel-qa'), document.getElementById('qa-header'));
    };

    // --- INICIALIZACIÓN ---
    inicializarArbol();
    makeDraggable(panelTreeview, document.getElementById('treeview-header'));
    makeDraggable(panelCodigo, document.getElementById('codigo-header'));
    makeDraggable(panelLLM, document.getElementById('llm-header'));
    makeDraggable(panelWidgets, document.getElementById('widgets-header'));
    makeDraggable(document.getElementById('panel-variables-globales'), document.getElementById('variables-globales-header'));
    setupHtmlLoader();
    setupProjectHandlers(); // ADDED
    setupPanelControls();
    setupToggles();
    setupLiveTextEditor();
    setupTreeDragAndDrop();
    setupVisualDragAndDrop(); // NUEVO
    setupShortcuts();
    setupWidgetImporter();
    setupQAPanel();
    loadWidgetsFromLocalStorage();
    actualizarPanelWidgets();
    renderGlobalVariables();
    applyGlobalVariables();
    saveState();
});
