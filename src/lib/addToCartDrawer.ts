interface CartSelectors {
  forms: string[];
  buttons: string[];
}

const shopifyAjaxAddToCart = async (variantId: string, sectionId: string) => {
  const formData = new FormData();
  formData.append("id", variantId);
  formData.append("quantity", "1");
  formData.append("sections", sectionId);
  formData.append("sections_url", window.location.pathname);

  try {
    const res = await fetch("/cart/add", {
      method: "POST",
      headers: {
        "X-Requested-With": "XMLHttpRequest",
        "Accept": "application/json",
      },
      body: formData,
    });
    if (!res.ok) return null;
    const json = await res.json();
    let html = json.sections?.[sectionId];
    
    // Fallback if section not returned in response
    if (!html) {
      const sectionRes = await fetch(`/?section_id=${sectionId}`);
      if (sectionRes.ok) html = await sectionRes.text();
    }
    return { json, html };
  } catch (e) {
    console.error("AJAX Cart Error:", e);
    return null;
  }
};

const CONFIG: {
  selectors: CartSelectors;
  specialStores: {
    [key: string]: {
      name: string;
      handler: (variantId: string, productId?: string) => Promise<boolean>;
    };
  };
} = {
  selectors: {
    forms: [
      "#product-form-template--18762141761757__cc770632-b78d-42ab-89fe-7f766e1a3d7a",
      'form[action="/cart/add"]',
      ".product-item__action-list", //apkamart
      "product-form form",
      ".shopify-product-form",
      ".product-form",
      "[data-product-form]",
      '[data-type="add-to-cart-form"]',
      "quick-add-product form",
      "product-form .shopify-product-form",
      'form[id*="product-form-template"]',
      "form.main-product-form",
      'form[class*="product-form-template"]',
    ],
    buttons: [
      "product-item .addtocart-showbag",
      ".product-card__mobile-quick-buy-button", //lap-care
      "button[is=\"custom-button\"]", //lap-care
      "button[data-action=\"add-to-cart\"]", //apkamart
      ".product-item__action-button[data-action=\"add-to-cart\"]", //apkamart
      "#product-form-template--18762141761757__cc770632-b78d-42ab-89fe-7f766e1a3d7a .Sd_addProduct",
      'button[name="add"]',
      "button[data-atc-form]",
      ".t4s-product-form__submit",
      'button[type="submit"][name="add"]',
      ".product-form__submit",
      ".js-product-button-add-to-cart",
      ".addtocart-showbag",
      ".tt-btn-addtocart",
      '.button--secondary[type="submit"]',
      "[data-add-to-cart]",
      ".add-to-cart-button",
      'gp-product-button button[type="submit"][data-state="idle"]',
      ".quick-add__button[data-add-to-cart]",
      ".product-form__submit.button.button--full-width",
      "add-to-cart[data-variant-id]",
      'button[type="submit"][name="add"].add-to-cart',
      "button.add-to-cart",
      "button[data-atc-text]",
      "button.add-to-cart.sf__btn",
    ],
  },
  specialStores: {
    "hoindiacl.myshopify.com": {
      name: "HOIndia",
      handler: async (
        variantId: string,
        productId?: string
      ): Promise<boolean> => {
        try {
          // Find the cart form
          const form = document.querySelector<HTMLFormElement>(
            'form[action="/cart/add"]'
          );
          if (!form) return false;

          // Find form elements
          const variantInput =
            form.querySelector<HTMLInputElement>('input[name="id"]');
          const productIdInput = form.querySelector<HTMLInputElement>(
            'input[name="product-id"]'
          );
          const offerInput = form.querySelector<HTMLInputElement>(
            'input[name="properties[offer]"]'
          );

          if (!variantInput) return false;

          // Try multiple button selectors to find the right one
          // First try inside the form, then try in parent containers and nearby elements
          const buttonSelectors = [
            'button[name="add"]',
            'button[type="submit"]',
            ".add-to-cart-button",
            ".product-form__submit",
            ".quick-add__submit",
            ".atc-button",
            "button[data-cart-quantity]",
          ];

          let button = null;

          // Strategy 1: Search inside the form
          for (const selector of buttonSelectors) {
            button = form.querySelector<HTMLButtonElement>(selector);
            if (button) break;
          }

          // Strategy 2: If not found in form, search in parent container and siblings
          if (!button) {
            const formParent = form.parentElement;
            if (formParent) {
              for (const selector of buttonSelectors) {
                button = formParent.querySelector<HTMLButtonElement>(selector);
                if (button) break;
              }
            }
          }

          // Strategy 3: Search in the entire document (as fallback)
          if (!button) {
            for (const selector of buttonSelectors) {
              const buttons =
                document.querySelectorAll<HTMLButtonElement>(selector);
              // Prefer buttons that are near the form (check if they're in the same section/container)
              for (const btn of buttons) {
                // Check if button is in a related container (same product section, etc.)
                const formContainer = form.closest(
                  ".product-form, .product, [data-product-id], .product-item"
                );
                const buttonContainer = btn.closest(
                  ".product-form, .product, [data-product-id], .product-item"
                );
                if (
                  formContainer &&
                  buttonContainer &&
                  formContainer === buttonContainer
                ) {
                  button = btn;
                  break;
                }
              }
              if (button) break;

              // If no related container match, use the first button found
              if (buttons.length > 0) {
                button = buttons[0];
                break;
              }
            }
          }

          // Strategy 4: Wait a bit and retry (for dynamically loaded buttons)
          if (!button) {
            await new Promise((resolve) => setTimeout(resolve, 300));

            // Retry all strategies
            for (const selector of buttonSelectors) {
              button = form.querySelector<HTMLButtonElement>(selector);
              if (button) break;
            }

            if (!button && form.parentElement) {
              for (const selector of buttonSelectors) {
                button =
                  form.parentElement.querySelector<HTMLButtonElement>(selector);
                if (button) break;
              }
            }
          }

          if (!button) {
            // Fallback: Try submitting the form directly
            try {
              bypassValidation(form);

              // Remove all required attributes
              const allRequiredInputs = form.querySelectorAll("[required]");
              allRequiredInputs.forEach((input) => {
                input.removeAttribute("required");
              });

              // Create a temporary submit button if needed
              const tempSubmitButton = document.createElement("button");
              tempSubmitButton.type = "submit";
              tempSubmitButton.style.display = "none";
              form.appendChild(tempSubmitButton);

              // Try form.requestSubmit() first (more standard)
              if (typeof form.requestSubmit === "function") {
                form.requestSubmit();
              } else {
                // Fallback to form.submit()
                form.submit();
              }

              // Remove temp button after a delay
              setTimeout(() => {
                tempSubmitButton.remove();
              }, 1000);

              return true;
            } catch (submitError) {
              return false;
            }
          }

          // Update variant input
          variantInput.value = variantId;

          // CRITICAL: Update button's data-cart-quantity if it exists
          const originalCartQuantity =
            button.getAttribute("data-cart-quantity");
          if (originalCartQuantity) {
            button.setAttribute("data-cart-quantity", variantId);
          }

          // Update product ID if provided and input exists
          if (productId && productIdInput) {
            productIdInput.value = productId;
          }

          // Handle the required offer property
          if (offerInput) {
            offerInput.removeAttribute("required");
            offerInput.classList.remove("required");
          }

          // Bypass validation
          bypassValidation(button);
          bypassValidation(form);

          // Remove any additional required attributes
          const requiredInputs = form.querySelectorAll("[required]");
          requiredInputs.forEach((input) => {
            input.removeAttribute("required");
          });

          // Trigger the click events
          const events = [
            new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
            new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          ];

          for (const event of events) {
            button.dispatchEvent(event);
            await new Promise((resolve) => setTimeout(resolve, 50));
          }

          return true;
        } catch (error) {
          return false;
        }
      },
    },
    "beyours-india.myshopify.com": {
      name: "BeyoursNativeATC",
      handler: async (variantId: string, productId?: string): Promise<boolean> => {
        try {
          const form = document.querySelector<HTMLFormElement>(
            'form.shopify-product-form[action="/cart/add"]'
          );
          if (!form) {
            console.log("[BeyoursATC] form not found");
            return false;
          }

          let variantInput =
            form.querySelector<HTMLInputElement>('input[name="id"]');
          if (!variantInput) {
            variantInput = document.createElement("input");
            variantInput.type = "hidden";
            variantInput.name = "id";
            form.appendChild(variantInput);
          }
          variantInput.value = variantId;

          const productIdInput = form.querySelector<HTMLInputElement>(
            'input[name="product-id"]'
          );
          if (productIdInput && productId) {
            productIdInput.value = productId;
          }

          const button = (form.querySelector<HTMLButtonElement>("#AddToCart") ||
            form.querySelector<HTMLButtonElement>(
              ".product-form__add-button.button"
            ) ||
            form.querySelector<HTMLButtonElement>(
              'button[type="submit"][data-product-add-to-cart-button]'
            )) as HTMLButtonElement | null;

          if (!button) {
            console.log("[BeyoursATC] button not found");
            return false;
          }

          bypassValidation(form);
          bypassValidation(button);

          const events = [
            new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
            new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          ];

          for (const event of events) {
            button.dispatchEvent(event);
            await new Promise((resolve) => setTimeout(resolve, 50));
          }

          return true;
        } catch (error) {
          console.log("[BeyoursATC] error", error);
          return false;
        }
      },
    },
    "mydesignation-store.myshopify.com": {
      name: "MyDesignation",
      handler: async (variantId: string): Promise<boolean> => {
        const addToCart = document.createElement("add-to-cart");
        addToCart.setAttribute("data-variant-id", variantId);
        addToCart.style.display = "none";
        document.body.appendChild(addToCart);

        try {
          const events = [
            new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
            new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          ];

          for (const event of events) {
            addToCart.dispatchEvent(event);
            await new Promise((resolve) => setTimeout(resolve, 50));
          }

          setTimeout(() => {
            const cartPopup = document.getElementById("CartPopup");
            if (cartPopup) cartPopup.classList.add("styles_active__");
          }, 1000);

          return true;
        } finally {
          addToCart.remove();
        }
      },
    },
    "primal-gray.myshopify.com": {
      name: "PrimalGray",
      handler: async (variantId: string): Promise<boolean> => {
        const form = document.querySelector<HTMLFormElement>(
          'product-item form[action="/cart/add"]'
        );
        if (!form) return false;

        const variantInput =
          form.querySelector<HTMLInputElement>('input[name="id"]');
        if (variantInput) variantInput.value = variantId;

        const button =
          form.querySelector<HTMLButtonElement>(".addtocart-showbag");
        if (!button) return false;

        const events = [
          new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
          new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
          new MouseEvent("click", { bubbles: true, cancelable: true }),
        ];

        for (const event of events) {
          button.dispatchEvent(event);
          await new Promise((resolve) => setTimeout(resolve, 50));
        }

        return true;
      },
    },
    "iamcaffeine.myshopify.com": {
      name: "IamCaffeine",
      handler: async (variantId: string): Promise<boolean> => {
        const form = document.querySelector<HTMLFormElement>(
          '#quick-add-7940475945053, form[action="/cart/add"], product-form form'
        );
        if (!form) return false;

        const variantInput =
          form.querySelector<HTMLInputElement>('input[name="id"]');
        if (variantInput) variantInput.value = variantId;

        const button = form.querySelector<HTMLButtonElement>(
          '#quick-add-7940475945053-submit, button[type="submit"], .quick-add__submit'
        );
        if (!button) return false;

        for (const eventType of ["mousedown", "mouseup", "click"]) {
          button.dispatchEvent(
            new MouseEvent(eventType, { bubbles: true, cancelable: true })
          );
          await new Promise((resolve) => setTimeout(resolve, 50));
        }

        return true;
      },
    },
    "dchica.myshopify.com": {
      name: "DChica",
      handler: async (v: string) => {
        await fetch("/cart/add.js", {
          method: "POST",
          body: `id=${v}`,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        });
        (document.querySelector("#cart-icon-bubble") as HTMLElement)?.click();
        return true;
      },
    },
    "charmacy-india-store.myshopify.com": {
      name: "CharmacyIndia",
      handler: async (variantId: string, productId?: string) => {
        if (!productId) return false;
        const form = Array.from(
          document.querySelectorAll('form[action*="/cart/add"]')
        ).find(
          (form) =>
            form.querySelector('select[name="id"]') &&
            form.querySelector('input[name="product-id"]') &&
            form.querySelector("button[data-add-to-cart]")
        ) as HTMLFormElement | undefined;
        if (!form) return false;
        const select =
          form.querySelector<HTMLSelectElement>('select[name="id"]')!;
        const productIdInput = form.querySelector<HTMLInputElement>(
          'input[name="product-id"]'
        )!;
        const button = form.querySelector<HTMLButtonElement>(
          "button[data-add-to-cart]"
        )!;
        select.innerHTML = `<option value="${variantId}">_</option>`;
        select.value = variantId;
        productIdInput.value = productId;
        ["change", "input"].forEach((e) =>
          select.dispatchEvent(new Event(e, { bubbles: true }))
        );
        setTimeout(() => button.click(), 100);
        return true;
      },
    },
    "perfora-care.myshopify.com": {
      name: "PerforaCare",
      handler: async (
        variantId: string,
        productId?: string
      ): Promise<boolean> => {
        try {
          const tempForm = document.createElement("form");
          tempForm.setAttribute("method", "post");
          tempForm.setAttribute("action", "/cart/add");
          tempForm.setAttribute("accept-charset", "UTF-8");
          tempForm.classList.add("form");
          tempForm.setAttribute("enctype", "multipart/form-data");
          tempForm.setAttribute("novalidate", "novalidate");
          tempForm.setAttribute("data-type", "add-to-cart-form");
          tempForm.style.display = "none";

          tempForm.innerHTML = `
                        <input type="hidden" name="form_type" value="product">
                        <input type="hidden" name="utf8" value="✓">
                        <input type="hidden" name="id" value="${variantId}">
                        <button type="button" name="add" class="customaddbtn" data-sold-out-message="true">
                            <span class="atc-text">Add to cart</span>
                        </button>
                        <input type="hidden" name="product-id" value="${
                          productId || "7581284204751"
                        }">
                        <input type="hidden" name="section-id" value="template--16095960694991__featured_collections_9mbR4c">
                    `;

          document.body.appendChild(tempForm);

          const button =
            tempForm.querySelector<HTMLButtonElement>(".customaddbtn");
          if (!button) return false;

          if (typeof (window as any).addToCartOnClick === "function") {
            const mockEvent = {
              preventDefault: function () {},
              stopPropagation: function () {},
              currentTarget: button,
              target: button,
              type: "click",
            };

            (window as any).addToCartOnClick(mockEvent);
            await new Promise((resolve) => setTimeout(resolve, 2000));
            return true;
          } else {
            const events = [
              new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
              new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
              new MouseEvent("click", { bubbles: true, cancelable: true }),
            ];

            for (const event of events) {
              button.dispatchEvent(event);
              await new Promise((resolve) => setTimeout(resolve, 50));
            }

            return true;
          }
        } catch (error) {
          return false;
        } finally {
          const tempForms = document.querySelectorAll<HTMLFormElement>(
            'form[style="display: none;"]'
          );
          tempForms.forEach((form) => form.remove());
        }
      },
    },
    "attrangi1.myshopify.com": {
      name: "Attrangi",
      handler: async (variantId: string): Promise<boolean> => {
        try {
          const response = await fetch("/cart/add.js", {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: `id=${variantId}&quantity=1`,
          });

          return response.ok;
        } catch (error) {
          return false;
        }
      },
    },
    "56e65e-43.myshopify.com": {
      name: "Wellness Shop",
      handler: async (variantId: string): Promise<boolean> => {
        const addToCartElement = document.querySelector(
          "add-to-cart"
        ) as HTMLElement;
        if (!addToCartElement) return false;
        const originalVariantId =
          addToCartElement.getAttribute("data-variant-id");
        try {
          addToCartElement.setAttribute("data-variant-id", variantId);
          console.log("Variant ID set to:", variantId);
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const clickEvent = new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            view: window,
          });
          addToCartElement.dispatchEvent(clickEvent);
          await new Promise((resolve) => setTimeout(resolve, 500));
          return true;
        } finally {
          if (originalVariantId) {
            addToCartElement.setAttribute("data-variant-id", originalVariantId);
          }
        }
      },
    },
    "buy-wavex.myshopify.com": {
      name: "BuyWavex",
      handler: async (variantId: string): Promise<boolean> => {
        // Find the form with hardcoded variant (the one that opens drawer directly)
        const form = document
          .querySelector<HTMLFormElement>(
            'form[action="/cart/add"][class="variants"] input[name="id"][value="39277463437385"]'
          )
          ?.closest("form");

        if (!form) {
          console.log("BuyWavex: Form with hardcoded variant not found");
          return false;
        }

        const variantInput =
          form.querySelector<HTMLInputElement>('input[name="id"]');
        if (!variantInput) {
          console.log("BuyWavex: Variant input not found");
          return false;
        }

        const button = form.querySelector<HTMLButtonElement>(
          'button[type="submit"][name="add"]'
        );
        if (!button) {
          console.log("BuyWavex: Button not found");
          return false;
        }

        // Update variant ID
        variantInput.value = variantId;

        // Click the button exactly like the original - this will open the drawer
        const events = [
          new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
          new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
          new MouseEvent("click", { bubbles: true, cancelable: true }),
        ];

        for (const event of events) {
          button.dispatchEvent(event);
          await new Promise((resolve) => setTimeout(resolve, 50));
        }

        return true;
      },
    },
    "nytarranaturals.myshopify.com": {
      name: "NytarraNaturals",
      handler: async (variantId: string): Promise<boolean> => {
        try {
          // Find the specific form by its unique ID pattern
          const form = document.querySelector<HTMLFormElement>(
            'form[id*="AddToCartForm-template"][action="/cart/add"]'
          );

          if (!form) {
            console.log("NytarraNaturals: Form not found");
            return false;
          }

          // Find the variant select dropdown
          const variantSelect =
            form.querySelector<HTMLSelectElement>('select[name="id"]');
          const variantInput =
            form.querySelector<HTMLInputElement>('input[name="id"]');

          // Find the add to cart button
          const button = form.querySelector<HTMLButtonElement>(
            'button[type="submit"][name="add"][data-add-to-cart]'
          );
          if (!button) {
            console.log("NytarraNaturals: Button not found");
            return false;
          }

          // Update the variant selection (ensure the value is actually present)
          if (variantSelect) {
            let opt = variantSelect.querySelector(
              `option[value="${variantId}"]`
            ) as HTMLOptionElement | null;
            if (!opt) {
              const newOpt = document.createElement("option");
              newOpt.value = variantId;
              newOpt.text = "_";
              newOpt.selected = true;
              variantSelect.appendChild(newOpt);
              opt = newOpt;
            }
            variantSelect.value = variantId;
            if (opt) opt.selected = true;

            // Trigger change event to update any dependent elements
            variantSelect.dispatchEvent(new Event("change", { bubbles: true }));
            variantSelect.dispatchEvent(new Event("input", { bubbles: true }));
          } else if (variantInput) {
            variantInput.value = variantId;
          } else {
            // As a last resort, create hidden id input
            const hiddenInput = document.createElement("input");
            hiddenInput.type = "hidden";
            hiddenInput.name = "id";
            hiddenInput.value = variantId;
            form.appendChild(hiddenInput);
          }

          // Wait a bit for any dependent updates
          await new Promise((resolve) => setTimeout(resolve, 100));

          // Bypass any validation
          bypassValidation(button);
          bypassValidation(form);

          // Click the button to trigger the cart drawer
          const events = [
            new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
            new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          ];

          for (const event of events) {
            button.dispatchEvent(event);
            await new Promise((resolve) => setTimeout(resolve, 50));
          }

          return true;
        } catch (error) {
          console.log(
            `%cNytarraNaturals cart handler error: ${error}`,
            "color: red;"
          );
          return false;
        }
      },
    },
    "6facc6-ae.myshopify.com": {
      name: "MyshkaaATC",
      handler: async (variantId: string): Promise<boolean> => {
        console.log(
          `%c[MyshkaaATC] Starting addToCart with variantId: ${variantId}`,
          "color: blue; font-weight: bold;"
        );
        try {
          // Find the form with the specific ID pattern
          const formSelector = 'form[id*="product_form_"][action="/cart/add"]';
          const form = document.querySelector<HTMLFormElement>(formSelector);
          if (!form) {
            // Try to find any forms with similar patterns for debugging
            const allForms = document.querySelectorAll(
              "form[action*='/cart/add']"
            );
            const formsWithId = document.querySelectorAll(
              'form[id*="product"]'
            );
            if (allForms.length > 0) {
            }
            return false;
          }

          // Find the variant input OR select element
          let variantInput =
            form.querySelector<HTMLInputElement>('input[name="id"]');
          let variantSelect =
            form.querySelector<HTMLSelectElement>('select[name="id"]');

          // Fallback: check for variant-selector select element
          if (!variantSelect) {
            variantSelect = form.querySelector<HTMLSelectElement>(
              '#variant-selector, select.variant-selector, select[id*="variant"]'
            );
            if (variantSelect) {
            }
          }

          if (!variantInput && !variantSelect) {
            // Try to find all inputs and selects in the form for debugging
            const allInputs = form.querySelectorAll("input");
            const allSelects = form.querySelectorAll("select");
            return false;
          }

          if (variantSelect) {
            console.log(
              `%c[MyshkaaATC] ✅ Variant select found. Current value: ${variantSelect.value}`,
              "color: green;"
            );
          } else if (variantInput) {
            console.log(
              `%c[MyshkaaATC] ✅ Variant input found. Current value: ${variantInput.value}`,
              "color: green;"
            );
          }

          // Find the quick-add button - try multiple selectors
          const buttonSelectors = [
            'button[data-quick-shop-trigger="quick-add"]',
            'button[type="submit"][name="add"]',
            'button[type="submit"]',
            'button[name="add"]',
            ".product-form__submit",
            "button.add-to-cart",
            "button[data-add-to-cart]",
          ];

          let button: HTMLButtonElement | null = null;
          let usedSelector = "";

          for (const selector of buttonSelectors) {
            button = form.querySelector<HTMLButtonElement>(selector);
            if (button) {
              usedSelector = selector;
              break;
            }
          }

          console.log(
            `%c[MyshkaaATC] Button search result:`,
            "color: blue;",
            button
          );

          if (!button) {
            // Last resort: try to find any submit button in the form
            const allButtons = form.querySelectorAll("button");
            const submitButtons = Array.from(allButtons).filter(
              (btn) =>
                btn.type === "submit" || btn.getAttribute("type") === "submit"
            );

            if (submitButtons.length > 0) {
              button = submitButtons[0] as HTMLButtonElement;
              usedSelector = "fallback: first submit button";
              console.log(
                `%c[MyshkaaATC] Using fallback: first submit button found`,
                "color: orange;"
              );
            }
          }

          if (!button) {
            // Try to find all buttons in the form for debugging
            const allButtons = form.querySelectorAll("button");
            console.log(
              `%c[MyshkaaATC] ❌ Button not found with any selector`,
              "color: red; font-weight: bold;"
            );
            console.log(
              `%c[MyshkaaATC] Found ${allButtons.length} buttons in form`,
              "color: orange;"
            );
            if (allButtons.length > 0) {
              console.log(
                `%c[MyshkaaATC] Available buttons:`,
                "color: orange;",
                Array.from(allButtons).map((btn) => ({
                  type: btn.type,
                  name: btn.name,
                  className: btn.className,
                  text: btn.textContent?.trim().substring(0, 50),
                  dataAttributes: Array.from(btn.attributes)
                    .filter((attr) => attr.name.startsWith("data-"))
                    .map((attr) => `${attr.name}="${attr.value}"`),
                }))
              );
            }
            console.log(
              `%c[MyshkaaATC] Returning false - Button not found`,
              "color: red; font-weight: bold;"
            );
            return false;
          }

          console.log(
            `%c[MyshkaaATC] ✅ Button found using selector: ${usedSelector}`,
            "color: green;"
          );

          console.log(
            `%c[MyshkaaATC] ✅ Button found. Current data-product-id: ${button.getAttribute(
              "data-product-id"
            )}`,
            "color: green;"
          );

          // Update the variant ID - handle both input and select
          if (variantSelect) {
            const oldVariantValue = variantSelect.value;

            // Check if the option exists, if not create it
            let option = variantSelect.querySelector(
              `option[value="${variantId}"]`
            ) as HTMLOptionElement | null;

            if (!option) {
              option = document.createElement("option");
              option.value = variantId;
              option.text = "_";
              option.selected = true;
              variantSelect.appendChild(option);
            }

            variantSelect.value = variantId;
            if (option) option.selected = true;

            // Trigger change and input events to update any dependent elements
            variantSelect.dispatchEvent(new Event("change", { bubbles: true }));
            variantSelect.dispatchEvent(new Event("input", { bubbles: true }));
            
          } else if (variantInput) {
            const oldVariantValue = variantInput.value;
            variantInput.value = variantId;
          }

          // Update the button's data-product-id to match the variant ID
          const oldProductId = button.getAttribute("data-product-id");
          button.setAttribute("data-product-id", variantId);

          // Bypass any validation
          bypassValidation(button);
          bypassValidation(form);

          // Trigger the quick-add system by dispatching the appropriate events
          const events = [
            new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
            new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          ];

          for (const event of events) {
            button.dispatchEvent(event);
            await new Promise((resolve) => setTimeout(resolve, 50));
          }

          // Also try triggering the quick-shop-trigger event specifically
          const quickAddEvent = new CustomEvent("quick-shop-trigger", {
            bubbles: true,
            cancelable: true,
            detail: { productId: variantId },
          });
          button.dispatchEvent(quickAddEvent);
          return true;
        } catch (error) {
          return false;
        }
      },
    },
    "green-protein-web.myshopify.com": {
   name: "GreenProteinWeb",
      handler: async (
        variantId: string,
        productId?: string
      ): Promise<boolean> => {
        try {
          // Use fetch API to call /cart/add.js (AJAX endpoint) like the native button
          const formData = new FormData();
          formData.append("form_type", "product");
          formData.append("utf8", "✓");
          formData.append("quantity", "1");
          formData.append("id", variantId);
          
          if (productId) {
            formData.append("product-id", productId);
          }

          // Try to get section-id from existing forms on the page
          const existingForm = document.querySelector<HTMLFormElement>(
            'form[action="/cart/add"]'
          );
          if (existingForm) {
            const sectionIdInput = existingForm.querySelector<HTMLInputElement>(
              'input[name="section-id"]'
            );
            if (sectionIdInput && sectionIdInput.value) {
              formData.append("section-id", sectionIdInput.value);
            }
          }

          // Include sections parameter to get updated cart drawer HTML
          formData.append("sections", "mini-cart");

          // Make the AJAX request to /cart/add.js
          const response = await fetch("/cart/add.js", {
            method: "POST",
            headers: {
              "X-Requested-With": "XMLHttpRequest",
            },
            body: formData,
          });

          if (!response.ok) {
            console.log(
              `%cGreenProteinWeb: Cart add failed with status ${response.status}`,
              "color: red;"
            );
            return false;
          }

          // Parse the response
          const responseData = await response.json();

          // If response includes sections, update the cart drawer
          if (responseData.sections && responseData.sections["mini-cart"]) {
            const cartDrawerHtml = responseData.sections["mini-cart"];
            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = cartDrawerHtml;
            const newCartDrawer = tempDiv.querySelector("cart-drawer#mini-cart");
            const existingCartDrawer = document.querySelector("cart-drawer#mini-cart");
            
            if (newCartDrawer && existingCartDrawer) {
              existingCartDrawer.replaceWith(newCartDrawer);
            }
          }

          // Trigger cart update events
          document.dispatchEvent(
            new CustomEvent("cart:updated", { bubbles: true })
          );
          window.dispatchEvent(
            new CustomEvent("cart:updated", { bubbles: true })
          );

          // Wait a bit for cart to update
          await new Promise((resolve) => setTimeout(resolve, 300));

          // Open the cart drawer by clicking the cart button
          const cartButton = document.querySelector<HTMLAnchorElement>(
            'a[href="/cart"][is="toggle-link"][aria-controls="mini-cart"]'
          );
          if (cartButton) {
            cartButton.click();
          }

          return true;
        } catch (error) {
          console.log(
            `%cGreenProteinWeb cart handler error: ${error}`,
            "color: red;"
          );
          return false;
        }
      },
    },
    "indethnic-brand.myshopify.com": {
      name: "IndEthnicATC",
      handler: async (variantId: string): Promise<boolean> => {
        try {
          // Find the form with the specific ID pattern
          const form = document.querySelector<HTMLFormElement>(
            'form[id*="product_form_"][action="/cart/add"]'
          );

          if (!form) {
            console.log("IndEthnicBrand: Form not found");
            return false;
          }

          // Find the variant input
          const variantInput =
            form.querySelector<HTMLInputElement>('input[name="id"]');
          if (!variantInput) {
            console.log("IndEthnicBrand: Variant input not found");
            return false;
          }

          // Find the add to cart button
          const button = form.querySelector<HTMLButtonElement>(
            'button[type="submit"].product-card__quick-add-button'
          );
          if (!button) {
            console.log("IndEthnicBrand: Button not found");
            return false;
          }

          // Update the variant ID
          variantInput.value = variantId;

          // Ensure the force_open_drawer parameter is present
          let onSuccessInput = form.querySelector<HTMLInputElement>(
            'input[name="on_success"]'
          );
          if (!onSuccessInput) {
            // Create the input if it doesn't exist
            onSuccessInput = document.createElement("input");
            onSuccessInput.type = "hidden";
            onSuccessInput.name = "on_success";
            form.appendChild(onSuccessInput);
          }
          onSuccessInput.value = "force_open_drawer";

          // Bypass any validation
          bypassValidation(button);
          bypassValidation(form);

          // Click the button to trigger the cart drawer
          const events = [
            new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
            new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          ];

          for (const event of events) {
            button.dispatchEvent(event);
            await new Promise((resolve) => setTimeout(resolve, 50));
          }

          return true;
        } catch (error) {
          console.log(
            `%cIndEthnicBrand cart handler error: ${error}`,
            "color: red;"
          );
          return false;
        }
      },
    },
    "manetain-store.myshopify.com": {
      name: "ManetainStore",
      handler: async (v: string) => {
        await fetch("/cart/add.js", {
          method: "POST",
          body: `id=${v}`,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        });
        (document.querySelector("#flo-cart-icon") as HTMLElement)?.click();
        return true;
      },
    },
    "origin-shop-official.myshopify.com": {
      name: "OriginShopOfficial",
      handler: async (variantId: string): Promise<boolean> => {
        try {
          // First, try to find an existing add-to-cart element
          const existingAddToCart = document.querySelector(
            "add-to-cart"
          ) as HTMLElement;

          if (existingAddToCart) {
            // Store original variant ID
            const originalVariantId =
              existingAddToCart.getAttribute("data-variant-id");

            try {
              // Update the variant ID
              existingAddToCart.setAttribute("data-variant-id", variantId);

              // Wait a bit for any dependent updates
              await new Promise((resolve) => requestAnimationFrame(resolve));

              // Dispatch click events
              const events = [
                new MouseEvent("mousedown", {
                  bubbles: true,
                  cancelable: true,
                }),
                new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
                new MouseEvent("click", { bubbles: true, cancelable: true }),
              ];

              for (const event of events) {
                existingAddToCart.dispatchEvent(event);
                await new Promise((resolve) => setTimeout(resolve, 50));
              }

              // Wait for cart drawer to open
              await new Promise((resolve) => setTimeout(resolve, 500));

              return true;
            } finally {
              // Restore original variant ID if it existed
              if (originalVariantId) {
                existingAddToCart.setAttribute(
                  "data-variant-id",
                  originalVariantId
                );
              }
            }
          } else {
            // If no existing element, create a new one mimicking the exact structure
            const addToCart = document.createElement("add-to-cart");
            addToCart.setAttribute("data-variant-id", variantId);
            addToCart.className = "button button--small";

            // Add the text content
            addToCart.appendChild(document.createTextNode("Add to cart"));

            // Create and append the SVG icon
            const svg = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "svg"
            );
            svg.setAttribute("class", "icon icon-cart");
            svg.setAttribute("aria-hidden", "true");
            svg.setAttribute("focusable", "false");

            const use = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "use"
            );
            use.setAttribute("href", "#icon-cart");
            svg.appendChild(use);

            addToCart.appendChild(svg);
            addToCart.style.display = "none";
            document.body.appendChild(addToCart);

            try {
              // Wait a bit for the element to be ready
              await new Promise((resolve) => requestAnimationFrame(resolve));

              // Dispatch click events
              const events = [
                new MouseEvent("mousedown", {
                  bubbles: true,
                  cancelable: true,
                }),
                new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
                new MouseEvent("click", { bubbles: true, cancelable: true }),
              ];

              for (const event of events) {
                addToCart.dispatchEvent(event);
                await new Promise((resolve) => setTimeout(resolve, 50));
              }

              // Wait for cart drawer to open
              await new Promise((resolve) => setTimeout(resolve, 500));

              return true;
            } finally {
              addToCart.remove();
            }
          }
        } catch (error) {
          console.log(
            `%cOriginShopOfficial cart handler error: ${error}`,
            "color: red;"
          );
          return false;
        }
      },
    },
    "jfdrb9-hz.myshopify.com": {
      name: "TvarrStore",
      handler: async (v: string) => {
        await fetch("/cart/add.js", {
          method: "POST",
          body: `id=${v}`,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        });
        (document.querySelector("#cart-icon-bubble") as HTMLElement)?.click();
        return true;
      },
    },
    "haltnutrition.myshopify.com": {
      name: "HaltNutrition",
      handler: async (variantId: string): Promise<boolean> => {
        try {
          // Find the add to cart button with data-variant-id and data-action-atc
          const button = document.querySelector<HTMLAnchorElement>(
            "a.t4s-pr-addtocart[data-variant-id][data-action-atc]"
          );

          if (!button) {
            console.log("HaltNutrition: Add to cart button not found");
            return false;
          }

          // Update the variant ID in the button's data attribute
          button.setAttribute("data-variant-id", variantId);

          // Trigger the click events to activate their custom add to cart
          const events = [
            new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
            new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          ];

          for (const event of events) {
            button.dispatchEvent(event);
            await new Promise((resolve) => setTimeout(resolve, 50));
          }

          return true;
        } catch (error) {
          console.log(
            `%cHaltNutrition cart handler error: ${error}`,
            "color: red;"
          );
          return false;
        }
      },
    },
    "vastramay.myshopify.com": {
      name: "Vastramay",
      handler: async (
        variantId: string,
        productId?: string
      ): Promise<boolean> => {
        try {
          // Try to use an existing form first (safer if present)
          const existingForm = document.querySelector<HTMLFormElement>(
            'form[action="/cart/add"][data-type="add-to-cart-form"], form[id*="quick-add"][action="/cart/add"]'
          );

          if (existingForm) {
            // Ensure variant id input
            let idInput =
              existingForm.querySelector<HTMLInputElement>('input[name="id"]');
            if (!idInput) {
              idInput = document.createElement("input");
              idInput.type = "hidden";
              idInput.name = "id";
              existingForm.appendChild(idInput);
            }
            idInput.value = variantId;

            // Ensure product-id if available
            const productIdInput = existingForm.querySelector<HTMLInputElement>(
              'input[name="product-id"]'
            );
            if (productId && productIdInput) {
              productIdInput.value = productId;
            }

            // Find the matching button
            const existingButton =
              existingForm.querySelector<HTMLButtonElement>(
                'button[type="submit"].js-product-button-add-to-cart, button[data-js-product-button-add-to-cart]'
              );
            if (existingButton) {
              bypassValidation(existingButton);
              bypassValidation(existingForm);
              for (const evt of ["mousedown", "mouseup", "click"]) {
                existingButton.dispatchEvent(
                  new MouseEvent(evt, { bubbles: true, cancelable: true })
                );
                await new Promise((r) => setTimeout(r, 50));
              }
              return true;
            }
          }

          // Fallback: Mimic exact form/button structure and trigger it
          // Try to discover product-id and section-id from any existing product form on the page
          const probeForm = document.querySelector<HTMLFormElement>(
            'form[action="/cart/add"][data-type="add-to-cart-form"]'
          );
          const discoveredProductId =
            productId ||
            probeForm?.querySelector<HTMLInputElement>(
              'input[name="product-id"]'
            )?.value ||
            "";
          const discoveredSectionId =
            probeForm?.querySelector<HTMLInputElement>(
              'input[name="section-id"]'
            )?.value || "";

          const tempForm = document.createElement("form");
          tempForm.setAttribute("method", "post");
          tempForm.setAttribute("action", "/cart/add");
          tempForm.className = "form m-0";
          tempForm.setAttribute("accept-charset", "UTF-8");
          tempForm.setAttribute("enctype", "multipart/form-data");
          tempForm.setAttribute("novalidate", "novalidate");
          tempForm.setAttribute("data-type", "add-to-cart-form");
          tempForm.setAttribute("data-js-product-form", "");
          tempForm.style.position = "absolute";
          tempForm.style.left = "-99999px";

          tempForm.innerHTML = `
            <input type="hidden" name="form_type" value="product" tabindex="0">
            <input type="hidden" name="utf8" value="✓" tabindex="0">
            <button type="submit" name="add" class="btn btn--status js-product-button-add-to-cart" data-js-product-button-add-to-cart tabindex="0">
              <span class="d-flex flex-center"><span class="btn__text">Add To Cart</span></span>
              <span class="d-flex flex-center" data-button-content="added">Added</span>
              <span class="d-flex flex-center" data-button-content="sold-out">Sold Out</span>
              <span class="d-flex flex-center" data-button-content="pre-order"><span class="btn__text">Pre-Order</span></span>
            </button>
          `;

          const idHidden = document.createElement("input");
          idHidden.type = "hidden";
          idHidden.name = "id";
          idHidden.value = variantId;

          const productIdHidden = document.createElement("input");
          productIdHidden.type = "hidden";
          productIdHidden.name = "product-id";
          if (discoveredProductId) productIdHidden.value = discoveredProductId;

          const sectionIdHidden = document.createElement("input");
          sectionIdHidden.type = "hidden";
          sectionIdHidden.name = "section-id";
          if (discoveredSectionId) sectionIdHidden.value = discoveredSectionId;

          tempForm.appendChild(idHidden);
          tempForm.appendChild(productIdHidden);
          tempForm.appendChild(sectionIdHidden);

          document.body.appendChild(tempForm);

          const tempButton = tempForm.querySelector<HTMLButtonElement>(
            "button.js-product-button-add-to-cart"
          );
          if (!tempButton) {
            tempForm.remove();
            console.log("Vastramay: Temp button not created");
            return false;
          }

          bypassValidation(tempButton);
          bypassValidation(tempForm);

          for (const evt of ["mousedown", "mouseup", "click"]) {
            tempButton.dispatchEvent(
              new MouseEvent(evt, { bubbles: true, cancelable: true })
            );
            await new Promise((r) => setTimeout(r, 50));
          }

          // Give the site's JS time to process
          await new Promise((r) => setTimeout(r, 300));
          tempForm.remove();
          return true;
        } catch (error) {
          console.log(
            `%cVastramay cart handler error: ${error}`,
            "color: red;"
          );
          return false;
        }
      },
    },
    "ekadhi.myshopify.com": {
      name: "EkadhiJewels",
      handler: async (
        variantId: string,
        productId?: string
      ): Promise<boolean> => {
        try {
          // Find the form with the specific ID pattern
          const form = document.querySelector<HTMLFormElement>(
            'form[id*="product_form_"][action="/cart/add"].shopify-product-form'
          );

          if (!form) {
            console.log("EkadhiJewels: Form not found");
            return false;
          }

          // Find the variant input
          const variantInput =
            form.querySelector<HTMLInputElement>('input[name="id"]');
          if (!variantInput) {
            console.log("EkadhiJewels: Variant input not found");
            return false;
          }

          // Find the add to cart button
          const button = form.querySelector<HTMLButtonElement>(
            'button[type="submit"].product-card__quick-add-button'
          );
          if (!button) {
            console.log("EkadhiJewels: Button not found");
            return false;
          }

          // Update the variant ID
          variantInput.value = variantId;

          // Update product-id if provided and input exists
          if (productId) {
            const productIdInput = form.querySelector<HTMLInputElement>(
              'input[name="product-id"]'
            );
            if (productIdInput) {
              productIdInput.value = productId;
            }
          }

          // Ensure the force_open_drawer parameter is present
          let onSuccessInput = form.querySelector<HTMLInputElement>(
            'input[name="on_success"]'
          );
          if (!onSuccessInput) {
            // Create the input if it doesn't exist
            onSuccessInput = document.createElement("input");
            onSuccessInput.type = "hidden";
            onSuccessInput.name = "on_success";
            form.appendChild(onSuccessInput);
          }
          onSuccessInput.value = "force_open_drawer";

          // Bypass any validation
          bypassValidation(button);
          bypassValidation(form);

          // Click the button to trigger the cart drawer
          const events = [
            new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
            new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          ];

          for (const event of events) {
            button.dispatchEvent(event);
            await new Promise((resolve) => setTimeout(resolve, 50));
          }

          return true;
        } catch (error) {
          console.log(
            `%cEkadhiJewels cart handler error: ${error}`,
            "color: red;"
          );
          return false;
        }
      },
    },
    "artociti.myshopify.com": {
      name: "Artociti",
      handler: async (v: string) => {
        await fetch("/cart/add.js", {
          method: "POST",
          body: `id=${v}`,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        });
        (
          document.querySelector(
            'a[href="/cart"][data-drawer-options]'
          ) as HTMLElement
        )?.click();
        return true;
      },
    },
    "radboards.myshopify.com": {
      name: "Radboards",
      handler: async (
        variantId: string,
        productId?: string
      ): Promise<boolean> => {
        try {
          // Get section-id from the form if available
          const form = document.querySelector<HTMLFormElement>(
            'form[action="/cart/add"], form[action*="/cart/add"]'
          );
          const sectionIdInput = form?.querySelector<HTMLInputElement>(
            'input[name="section-id"]'
          );
          const sectionId = sectionIdInput?.value || "";

          // Step 1: Add to cart using /cart/add.js
          const formData = new URLSearchParams();
          formData.append("form_type", "product");
          formData.append("utf8", "✓"); // Will be URL encoded automatically
          formData.append("id", variantId);
          formData.append("quantity", "1");
          if (productId) {
            formData.append("product-id", productId);
          }
          if (sectionId) {
            formData.append("section-id", sectionId);
          }

          const addResponse = await fetch("/cart/add.js", {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              Accept: "*/*",
              "X-Requested-With": "XMLHttpRequest",
            },
            body: formData.toString(),
          });

          if (!addResponse.ok) {
            console.log("Radboards: Add to cart failed");
            return false;
          }

          // Wait 1 second after first API success
          await new Promise((resolve) => setTimeout(resolve, 1000));

          // Step 2: Fetch cart.json to get the updated item count
          try {
            const cartJsonResponse = await fetch("/cart.json", {
              method: "GET",
              headers: {
                Accept: "application/json",
              },
            });

            if (cartJsonResponse.ok) {
              const cartData = await cartJsonResponse.json();
              const itemCount = cartData.item_count || 0;

              // Update the cart count in the header directly
              const existingCartCount = document.querySelector(
                "[data-header-cart-count]"
              );
              if (existingCartCount) {
                existingCartCount.textContent = itemCount.toString();
                existingCartCount.setAttribute(
                  "data-header-cart-count",
                  itemCount.toString()
                );
              }
            }
          } catch (error) {
            console.log(
              `%cRadboards: Failed to fetch cart.json: ${error}`,
              "color: orange;"
            );
          }

          // Step 3: Fetch cart-helper section
          const cartHelperResponse = await fetch("/?section_id=cart-helper", {
            method: "GET",
            headers: {
              Accept: "*/*",
            },
          });

          if (cartHelperResponse.ok) {
            const cartHelperHtml = await cartHelperResponse.text();

            // Parse the cart helper HTML response
            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = cartHelperHtml;

            // Find the cart form and subtotal in the response
            const newCartForm = tempDiv.querySelector("cart-form#AjaxCartForm");
            const newCartSubtotal = tempDiv.querySelector("#AjaxCartSubtotal");

            // Update cart form in the drawer (look inside sidebar-drawer)
            if (newCartForm) {
              const sidebarDrawer = document.querySelector(
                "sidebar-drawer#site-cart-sidebar"
              );
              const existingCartForm =
                sidebarDrawer?.querySelector("cart-form#AjaxCartForm") ||
                document.querySelector("cart-form#AjaxCartForm");
              if (existingCartForm) {
                existingCartForm.replaceWith(newCartForm);
              }
            }

            // Update cart subtotal in the drawer (look inside sidebar-drawer)
            if (newCartSubtotal) {
              const sidebarDrawer = document.querySelector(
                "sidebar-drawer#site-cart-sidebar"
              );
              const existingCartSubtotal =
                sidebarDrawer?.querySelector("#AjaxCartSubtotal") ||
                document.querySelector("#AjaxCartSubtotal");
              if (existingCartSubtotal) {
                existingCartSubtotal.replaceWith(newCartSubtotal);
              }
            }

            // Also try to update the cart count from the cart-helper section if available
            const newCartCount = tempDiv.querySelector(
              "[data-header-cart-count]"
            );
            if (newCartCount) {
              const existingCartCount = document.querySelector(
                "[data-header-cart-count]"
              );
              if (existingCartCount) {
                existingCartCount.textContent = newCartCount.textContent;
                existingCartCount.setAttribute(
                  "data-header-cart-count",
                  newCartCount.getAttribute("data-header-cart-count") || ""
                );
              }
            }

            // Trigger cart update events to ensure any JavaScript listeners are notified
            document.dispatchEvent(
              new CustomEvent("cart:updated", { bubbles: true })
            );
            window.dispatchEvent(
              new CustomEvent("cart:updated", { bubbles: true })
            );

            // Wait a bit for DOM updates to complete
            await new Promise((resolve) => setTimeout(resolve, 200));
          }

          // Step 4: Click the cart button to open the drawer
          const cartButton =
            document.querySelector<HTMLElement>("#cart-open-button");
          if (cartButton) {
            cartButton.click();
            // Wait a bit for drawer to open
            await new Promise((resolve) => setTimeout(resolve, 100));

            // After drawer opens, ensure the content is visible by triggering a refresh
            const sidebarDrawer = document.querySelector(
              "sidebar-drawer#site-cart-sidebar"
            );
            if (sidebarDrawer) {
              sidebarDrawer.dispatchEvent(
                new CustomEvent("cart:updated", { bubbles: true })
              );
            }
          }

          return true;
        } catch (error) {
          console.log(
            `%cRadboards cart handler error: ${error}`,
            "color: red;"
          );
          return false;
        }
      },
    },
    "phuljadi.myshopify.com": {
      name: "Phuljadi",
      handler: async (
        variantId: string,
        productId?: string
      ): Promise<boolean> => {
        try {
          // Get section-id from the form if available
          const form = document.querySelector<HTMLFormElement>(
            'form[id*="product-form-template"][action="/cart/add"]'
          );
          const sectionIdInput = form?.querySelector<HTMLInputElement>(
            'input[name="section-id"]'
          );
          const sectionId = sectionIdInput?.value || "";

          // Get the current product URL for sections_url
          const sectionsUrl = window.location.pathname;

          // Create FormData to match the exact API request
          const formData = new FormData();
          formData.append("form_type", "product");
          formData.append("utf8", "✓");
          formData.append("id", variantId);
          if (productId) {
            formData.append("product-id", productId);
          }
          if (sectionId) {
            formData.append("section-id", sectionId);
          }
          formData.append("sections", "cart-drawer,cart-icon-bubble");
          formData.append("sections_url", sectionsUrl);

          // Step 1: Add to cart
          const addResponse = await fetch("/cart/add", {
            method: "POST",
            headers: {
              Accept: "application/javascript",
              "X-Requested-With": "XMLHttpRequest",
            },
            body: formData,
          });

          if (!addResponse.ok) {
            console.log("Phuljadi: Add to cart failed");
            return false;
          }

          // Step 2: Fetch and update cart drawer content
          const cartDrawerResponse = await fetch("/cart?section_id=cart-drawer", {
            method: "GET",
            headers: {
              Accept: "*/*",
            },
          });

          if (cartDrawerResponse.ok) {
            const cartDrawerHtml = await cartDrawerResponse.text();
            
            // Update the cart drawer content in the DOM
            const cartDrawer = document.querySelector("cart-drawer");
            if (cartDrawer) {
              // Create a temporary container to parse the HTML
              const tempDiv = document.createElement("div");
              tempDiv.innerHTML = cartDrawerHtml;
              
              // Find the cart drawer content from the response
              const newCartDrawerContent = tempDiv.querySelector("cart-drawer");
              if (newCartDrawerContent) {
                // Replace the entire element to ensure proper re-initialization
                cartDrawer.replaceWith(newCartDrawerContent);
              }
            }
          }

          // Wait a bit for the cart to be fully updated
          await new Promise((resolve) => setTimeout(resolve, 300));

          // Step 3: Click the cart icon to open the drawer
          const cartIcon = document.querySelector<HTMLElement>(
            "#cart-icon-bubble, a[href='/cart'].header__icon--cart"
          );
          if (cartIcon) {
            cartIcon.click();
          }

          return true;
        } catch (error) {
          console.log(`%cPhuljadi cart handler error: ${error}`, "color: red;");
          return false;
        }
      },
    },
    "theluxurykase.myshopify.com": {
      name: "TheLuxuryKase",
      handler: async (variantId: string): Promise<boolean> => {
        try {
          console.log("[LuxuryKase] Adding to cart:", variantId);
          const result = await shopifyAjaxAddToCart(variantId, "cart-notification-product");
          if (!result?.html) return false;
          const container = document.getElementById("cart-notification-product");
          if (container) container.innerHTML = result.html;
          try {
            const cartRes = await fetch("/cart.js");
            if (cartRes.ok) {
              const cart = await cartRes.json();
              const subtotal = document.getElementById("cart-notification-subtotal");
              if (subtotal) subtotal.textContent = "Rs. " + (cart.total_price / 100).toFixed(2);
            }
          } catch (e) {}
          document.querySelector(".empty__cart__item")?.setAttribute("style", "display: none");
          ["cart__items", "empty__cart__button", "item__success_message"].forEach(cls => {
            const el = document.getElementsByClassName(cls)[0] || document.getElementById(cls);
            el?.classList.remove("no-js-inline");
          });
          document.getElementById("mini-cart-drawer")?.classList.add("active");
          (document.querySelector("cart-notification") as any)?.renderContents?.(result.json);
          console.log("[LuxuryKase] Drawer opened");
          return true;
        } catch (error) {
          console.error("[LuxuryKase] Handler error:", error);
          return false;
        }
      },
    },
      "athomstore.myshopify.com": {
      name: "AthomStore",
      handler: async (variantId: string): Promise<boolean> => {
        const response = await fetch("/cart/add.js", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: `id=${variantId}&quantity=1`,
        });
        if (!response.ok) return false;
        await fetch("/cart.js");
        document.querySelector<HTMLElement>(".cart-icon.openCartDrawer")?.click();
        return true;
      },
    },
      "lazo-india-store.myshopify.com": {
      name: "LazoIndia",
      handler: async (variantId: string) => {
        const formData = new FormData();
        formData.append("id", variantId);
        formData.append("quantity", "1");
        formData.append("sections", "cart-drawer,cart-icon-bubble");
        const response = await fetch("/cart/add", {
          method: "POST",
          headers: {
            "X-Requested-With": "XMLHttpRequest",
            Accept: "application/json",
          },
          body: formData,
        });
        const data = await response.json();
        if (data.sections?.["cart-drawer"]) {
          const tempDiv = document.createElement("div");
          tempDiv.innerHTML = data.sections["cart-drawer"];
          const cartDrawer = document.querySelector("cart-drawer");
          if (cartDrawer) {
            const newCartDrawer = tempDiv.querySelector("cart-drawer");
            if (newCartDrawer) {
              cartDrawer.innerHTML = newCartDrawer.innerHTML;
              cartDrawer.classList.remove("is-empty");
            } else {
              const cartItems = document.getElementById("CartDrawer-CartItems");
              const newCartItems = tempDiv.querySelector("#CartDrawer-CartItems");
              if (cartItems && newCartItems) {
                cartItems.innerHTML = newCartItems.innerHTML;
              }
              const cartFooter = document.getElementById("CartDrawer-Footer");
              const newCartFooter = tempDiv.querySelector("#CartDrawer-Footer");
              if (cartFooter && newCartFooter) {
                cartFooter.innerHTML = newCartFooter.innerHTML;
                cartFooter.classList.remove("is-empty");
              }
              const cartDrawerItems = document.querySelector("cart-drawer-items");
              if (cartDrawerItems) {
                cartDrawerItems.classList.remove("is-empty");
              }
            }
          }
        }
        if (data.sections?.["cart-icon-bubble"]) {
          const cartIconBubble = document.getElementById("cart-icon-bubble");
          if (cartIconBubble) {
            cartIconBubble.innerHTML = data.sections["cart-icon-bubble"];
          }
        }
        document.documentElement.dispatchEvent(new CustomEvent('cart:updated', { bubbles: true }));
        document.documentElement.dispatchEvent(new CustomEvent('cart:refresh', { bubbles: true }));
        const cartDrawer = document.querySelector("cart-drawer") as any;
        if (cartDrawer && typeof cartDrawer.open === 'function') {
          cartDrawer.open();
        } else {
            const cartIcon = document.getElementById("cart-icon-bubble");
            if (cartIcon) cartIcon.click();
        }
        return true;
      },
    },
  },
};

const bypassStores = ["dff598-2.myshopify.com"];
const directAtcStores = [
  "dreambiglittleco.myshopify.com",
  "dev-solara.myshopify.com",
];

// Safari detection (ignore Chrome on iOS)

function bypassValidation(element: HTMLElement | null): void {
  if (!element) return;

  const requiredInputs =
    element.querySelectorAll<HTMLInputElement>("[required]");
  requiredInputs.forEach((input) => {
    input.removeAttribute("required");
  });

  const form = element.closest<HTMLFormElement>("form");
  if (form) {
    const originalOnSubmit = form.onsubmit;
    form.onsubmit = function (e: Event) {
      e.stopImmediatePropagation();
      return true;
    };

    setTimeout(() => {
      form.onsubmit = originalOnSubmit;
    }, 1000);
  }

  element.removeAttribute("data-variant-selection-required");
  element.removeAttribute("data-requires-variant-selection");
  element.removeAttribute("data-validation");

  (element as HTMLButtonElement).disabled = false;
  element.classList.remove("disabled");

  const errorElements = document.querySelectorAll<HTMLElement>(
    ".product-form__error-message-wrapper"
  );
  errorElements.forEach((el) => {
    el.setAttribute("hidden", "");
  });
}

async function tryExistingElements(variantId: string): Promise<boolean> {
  const hasGoKwikCart = document.querySelector(".side-cart-header") !== null;

  if (
    hasGoKwikCart ||
    directAtcStores.includes((window as any).Shopify?.shop)
  ) {
    try {
      const response = await fetch("/cart/add.js", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: `id=${variantId}&quantity=1`,
      });

      if (response.ok) {
        return true;
      }
    } catch (error) {
      return false;
    }
  }

  const addToCartBtn = Array.from(document.querySelectorAll("button")).find(
    (btn) =>
      btn.textContent?.trim().toLowerCase().includes("add to cart") &&
      btn.dataset.productId
  );
  if (addToCartBtn) {
    addToCartBtn.dataset.productId = variantId;
    addToCartBtn.click();
    return true;
  }
        
  for (const buttonSelector of CONFIG.selectors.buttons) {
    const button = document.querySelector<HTMLButtonElement>(buttonSelector);
    // if (!button) continue
    if (button) {
      bypassValidation(button);
      const form = button.closest<HTMLFormElement>("form");     
      if (form) {
        bypassValidation(form);
      const variantInput =
          form.querySelector<HTMLInputElement>('input[name="id"]');
        if (variantInput) {
          variantInput.value = variantId;

          const events = [
            new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
            new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          ];

          for (const event of events) {
            button.dispatchEvent(event);
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
          return true;
        }
      }
    }
  }
  return false;
}

const shopfloAddToCart = async (
  variantId: string,
  orderAttributionToken: string
) => {
  await fetch("/" + "cart/add.json", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      items: [
        {
          id: variantId,
          quantity: 1,
        },
      ],
      attributes: {
        instavid_attribution_token: orderAttributionToken,
      },
    }),
  });

  const openDrawer = (window as any).handleFloCartBtn;

  if (openDrawer) {
    openDrawer();
  }
};

const gokwikAddToCart = async (
  variantId: string,
  orderAttributionToken: string,
  productId?: string
) => {
  const body = new URLSearchParams({
    id: variantId,
    quantity: "1",
    "attributes[instavid_attribution_token]": orderAttributionToken,
  }).toString();

  const response = await fetch("/cart/add.js", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  if (!response.ok) {
    return false;
  }

  const gokwikCheckoutClickFn = (window as any).gokwikCheckoutClickFn;

  if (gokwikCheckoutClickFn && typeof gokwikCheckoutClickFn === "function") {
    gokwikCheckoutClickFn(variantId, productId);
    return true;
  }
  return true; 
};

export async function addToCartDrawer(
  variantId: string,
  orderAttributionToken: string,
  productId?: string
): Promise<boolean> {
  const currentShop = (window as any).Shopify?.shop;

  const specialStore = CONFIG.specialStores[currentShop];
  const currentHostname = window.location.hostname;

  if (specialStore) {
    try {
      return await specialStore.handler(variantId, productId);
    } catch (error) {
      console.log(`%c${specialStore.name} cart handler error: ${error}`, "color: red;");
      return false;
    }
  }

  // Bypass Shopflo logic for brands which only use Shopflo for checkout, not add to cart
  const bypassShopfloHosts = ['www.muunhome.com', 'muunhome.com'];

  if (!bypassShopfloHosts.includes(currentHostname)) {
    const shopflo = (window as any).Shopflo;

    if (shopflo) {
      await shopfloAddToCart(variantId, orderAttributionToken);
      return true;
    }
  }

  // Bypass Gokwik logic for brands which only use Gokwik for checkout, not add to cart
  const bypassGokwikHosts = ['www.bagsetcetera.in', 'bagsetcetera.in', 'www.voganow.com', 'voganow.com', '1hairstop.in'];

  if (!bypassGokwikHosts.includes(currentHostname)) {
    const gokwikSdk = (window as any).gokwikSdk;
    const gokwik = (window as any).gokwik;

    if (gokwikSdk || gokwik) {
      await gokwikAddToCart(variantId, orderAttributionToken, productId);
      return true;
    }
  }

  if (bypassStores.includes(currentShop)) {
    return false;
  }

  let networkSuccess = false;

  const checkCartAddEntry = (entry: any) => {
    const entryName = entry.name || entry.url || "";
    const responseStatus =
      entry.responseStatus ||
      entry.status ||
      entry.response?.status ||
      (entry.transferSize > 0 ? 200 : 0);

    return (
      entryName.includes("/cart/add") &&
      responseStatus >= 200 &&
      responseStatus < 300
    );
  };

  const observer = new PerformanceObserver((list) => {
    list.getEntries().forEach((entry) => {
      if (checkCartAddEntry(entry)) {
        networkSuccess = true;
      }
    });
  });

  observer.observe({ type: "resource", buffered: true });

  try {
    const existingSuccess = await tryExistingElements(variantId);

    await new Promise((resolve) => setTimeout(resolve, 2500));

    try {
      const allResourceEntries = performance.getEntriesByType("resource");
      for (const entry of allResourceEntries) {
        if (checkCartAddEntry(entry)) {
          networkSuccess = true;
          break;
        }
      }
    } catch (e) {
      console.log(`%cError in checkCartAddEntry: ${e}`, "color: red;");
    }

    // Safari-specific fallback: If using default CONFIG path and button click succeeded,
    // assume network request also succeeded (Safari's PerformanceObserver might miss it)
    const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
    if (isSafari && existingSuccess && !networkSuccess && !specialStore) {
      // Default CONFIG path succeeded, so the button click worked
      // In Safari, if button mimicry succeeded, the network request likely succeeded too
      networkSuccess = true;
    }

    return existingSuccess && networkSuccess;
  } catch (error) {
    return false;
  } finally {
    observer.disconnect();
  }
}
