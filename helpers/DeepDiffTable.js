const compare = require('crud-object-diff');
const Diff = require('diff');

const IsNullOrEmptyOrUndefined = (v) => {
    return (v === undefined || v === null || (v || '').toString().trim() === '');
}

const FormatObjectToHuman = (_obj, excludeFields) => {
    let _out = [];
    Object.keys(_obj).map(key => {
        let _next = false;
        if (excludeFields && excludeFields.indexOf(key) !== -1) {
            _next = true;
        }

        if (!_next) {
            if (!IsNullOrEmptyOrUndefined(_obj[key])) {
                _out.push(key + ': ' + _obj[key]);
            }
        }
    });
    return _out;
}

module.exports = {
    DeepDiffTable: (oldTable, newTable, primaryKey, excludeFields) => {
        const { createdVals, updatedVals, deletedVals } = compare.compareObjectVals([oldTable, newTable], primaryKey);
        // const diff = Diff.diffArrays(prevProductsData, newProductsData);
    
        const HumanDiff = require('human-object-diff');
        const { diff } = new HumanDiff({ prefilter: excludeFields, templates: { N: 'FIELD: NEWVALUE &#10140; was added', D: 'FIELD: OLDVALUE &#10140; was deleted', E: 'FIELD: OLDVALUE &#10140; NEWVALUE' } });
    
        let updatedDiff = [];
        // let createdVals =
        let _changes = '';
        if (updatedVals) {
            updatedVals.forEach((updated) => {
                const prev = oldTable.find(f => f[primaryKey] === updated[primaryKey]);
    
                // const _diff = Diff.diffJson(prev, updated);
                const _edited = diff(prev, updated);
    
                if (_edited.length > 0) {
                    updatedDiff.push(_edited.join('\r\n'));
                }
     
            });
    
            if (updatedDiff.length > 0) {
                _changes += '<em>Updated Values:</em>\r\n' + updatedDiff.join('\r\n') + '\r\n';
            }
        }
    
        let _new = [];
        if (createdVals) {
            (createdVals || []).forEach(created => {
                _new.push(FormatObjectToHuman (created, excludeFields).join('\r\n'));
            });
    
            if (_new.length > 0) {
                _changes += '<em>Add Record:</em>\r\n' + _new.join('\r\n') + '\r\n';
            }
        }
    
        let _del = [];
        if (deletedVals) {
            (deletedVals || []).forEach(deleted => {
                _del.push(FormatObjectToHuman(deleted, excludeFields));
            });
    
            if (_del.length > 0) {
                _changes += '<em>Deleted Record:</em>\r\n' + _del.join('\r\n') + '\r\n';
            }
        }
        return _changes;
    }
}